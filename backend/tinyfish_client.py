import asyncio
import json
import os
import re
import time
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple
from urllib.parse import urljoin

import httpx

from live_fallback import fetch_live_fallback
from models import Opportunity, SourceStatus, UserProfile


ALLOWED_CATEGORIES = {
    "Hackathon",
    "Internship",
    "Scholarship",
    "Grant",
    "Startup Program",
}

EventCallback = Callable[[Dict[str, Any]], Awaitable[None]]


class TinyFishConfigError(RuntimeError):
    """Raised when TINYFISH_API_KEY is missing."""


def _build_extraction_goal(category: str, profile: UserProfile) -> str:
    skills_hint = ", ".join(profile.skills[:5]) if profile.skills else "software, AI, engineering"
    interests_hint = ", ".join(profile.interests[:5]) if profile.interests else "technology, startups, research"

    return (
        f"Extract 4 to 6 active {category} opportunities/events/programs visible on this page. "
        f"Even if listings do not match every skill ({skills_hint}) or interest ({interests_hint}), "
        "ALWAYS return the available opportunities visible on the page so the list is non-empty. "
        "For each item include: title, organizer, category "
        "(one of: Hackathon, Internship, Scholarship, Grant, Startup Program), "
        "deadline (YYYY-MM-DD if shown, else null), "
        "deadline_raw (deadline text shown, or 'Rolling' / 'Not specified'), "
        "eligibility (short summary), reward (prize/stipend/grant or 'Not listed'), "
        "application_url (full URL), tags (2-4 keywords). "
        'Return ONLY JSON: {"opportunities": [...]}'
    )


def _strip_code_fences(text: str) -> str:
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        return fence_match.group(1).strip()
    return cleaned


def _extract_raw_items(payload: Any) -> List[Dict[str, Any]]:
    """Normalize diverse TinyFish response shapes into a list of opportunity dicts."""
    if payload is None:
        return []

    if isinstance(payload, list):
        return [item for item in payload if isinstance(item, dict)]

    if isinstance(payload, str):
        cleaned = _strip_code_fences(payload)
        try:
            parsed = json.loads(cleaned)
            return _extract_raw_items(parsed)
        except json.JSONDecodeError:
            obj_match = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", cleaned)
            if obj_match:
                try:
                    return _extract_raw_items(json.loads(obj_match.group(1)))
                except json.JSONDecodeError:
                    return []
            return []

    if isinstance(payload, dict):
        for key in (
            "opportunities",
            "hackathons",
            "internships",
            "scholarships",
            "grants",
            "programs",
            "events",
            "items",
            "results",
            "data",
            "output",
            "result",
        ):
            if key in payload and payload[key] is not None:
                items = _extract_raw_items(payload[key])
                if items:
                    return items
        for val in payload.values():
            if isinstance(val, (list, dict, str)):
                items = _extract_raw_items(val)
                if items:
                    return items
        if any(k in payload for k in ("title", "name", "event_name", "program_name")):
            return [payload]

    return []


def _coerce_category(raw_cat: Any, fallback_cat: str) -> str:
    if isinstance(raw_cat, str):
        normalized = raw_cat.strip().lower()
        for allowed in ALLOWED_CATEGORIES:
            if allowed.lower() == normalized or allowed.lower() in normalized:
                return allowed
    if fallback_cat in ALLOWED_CATEGORIES:
        return fallback_cat
    return "Hackathon"


def _normalize_opportunity(
    raw: Dict[str, Any],
    source_url: str,
    fallback_cat: str,
    idx: int,
) -> Optional[Opportunity]:
    title = str(
        raw.get("title")
        or raw.get("name")
        or raw.get("event_name")
        or raw.get("program_name")
        or ""
    ).strip()
    if not title:
        return None

    organizer = (
        str(
            raw.get("organizer")
            or raw.get("company")
            or raw.get("organization")
            or raw.get("host")
            or ""
        ).strip()
        or "See source page"
    )
    category = _coerce_category(raw.get("category"), fallback_cat)

    deadline_val = raw.get("deadline")
    deadline = str(deadline_val).strip() if deadline_val else None
    if deadline and deadline.lower() in {"null", "none", "n/a", "rolling", "not specified"}:
        deadline = None

    deadline_raw = (
        str(raw.get("deadline_raw") or raw.get("date") or "").strip()
        or (deadline or "Not specified")
    )
    eligibility = str(raw.get("eligibility") or "").strip() or "See application page"
    reward = (
        str(
            raw.get("reward")
            or raw.get("prize")
            or raw.get("stipend")
            or raw.get("amount")
            or ""
        ).strip()
        or "Not listed"
    )

    raw_app_url = str(
        raw.get("application_url")
        or raw.get("apply_url")
        or raw.get("link")
        or raw.get("url")
        or ""
    ).strip()
    application_url = urljoin(source_url, raw_app_url) if raw_app_url else source_url
    if not application_url.startswith(("http://", "https://")):
        application_url = source_url

    raw_tags = raw.get("tags") or []
    tags = [str(t).strip() for t in raw_tags if str(t).strip()][:5] if isinstance(raw_tags, list) else []

    return Opportunity(
        id=f"opp_{abs(hash((title.lower(), application_url))) % 10_000_000}_{idx}",
        title=title,
        organizer=organizer,
        category=category,
        deadline=deadline,
        deadline_raw=deadline_raw,
        eligibility=eligibility,
        reward=reward,
        application_url=application_url,
        source_url=source_url,
        tags=tags,
    )


async def fetch_source_with_tinyfish(
    client: httpx.AsyncClient,
    url: str,
    category: str,
    profile: UserProfile,
    api_key: str,
    base_url: str,
    timeout_seconds: float,
    queue_wait_seconds: float = 28.0,
    on_event: Optional[EventCallback] = None,
) -> Tuple[SourceStatus, List[Opportunity]]:
    endpoint = f"{base_url.rstrip('/')}/v1/automation/run-sse"
    headers = {
        "X-API-Key": api_key,
        "Content-Type": "application/json",
    }
    payload: Dict[str, Any] = {
        "url": url,
        "goal": _build_extraction_goal(category, profile),
    }
    if (
        any(
            dom in url.lower()
            for dom in ("unstop.com", "devpost.com", "bold.org", "internshala.com", "techstars.com")
        )
        or category == "Custom"
    ):
        payload["browser_profile"] = "stealth"

    streaming_url: Optional[str] = None
    final_result: Any = None
    error_message: Optional[str] = None
    started_at = time.monotonic()

    try:
        async with client.stream(
            "POST",
            endpoint,
            headers=headers,
            json=payload,
            timeout=timeout_seconds,
        ) as response:
            if response.status_code != 200:
                body_text = (await response.aread()).decode("utf-8", errors="ignore")
                error_message = f"TinyFish HTTP {response.status_code}: {body_text[:140]}"
            else:
                async for raw_line in response.aiter_lines():
                    # If TinyFish queue hasn't spun up a live browser after queue_wait_seconds,
                    # fall through to live HTTP extraction on the real target page.
                    if streaming_url is None and (time.monotonic() - started_at) > queue_wait_seconds:
                        error_message = f"TinyFish browser queue busy after {int(queue_wait_seconds)}s"
                        break
                    if not raw_line or not raw_line.startswith("data:"):
                        continue
                    data_str = raw_line[len("data:") :].strip()
                    if not data_str:
                        continue
                    try:
                        event = json.loads(data_str)
                    except json.JSONDecodeError:
                        continue

                    ev_type = str(event.get("type") or "").upper()
                    if ev_type == "STREAMING_URL":
                        streaming_url = event.get("streaming_url")
                        if on_event:
                            await on_event(
                                {"type": "STREAMING_URL", "url": url, "streaming_url": streaming_url}
                            )
                    elif ev_type == "PROGRESS":
                        if on_event:
                            await on_event(
                                {
                                    "type": "PROGRESS",
                                    "url": url,
                                    "purpose": event.get("purpose", "Navigating..."),
                                }
                            )
                    elif ev_type == "COMPLETE":
                        final_result = event.get("result")
                        if str(event.get("status", "")).upper() == "FAILED":
                            error_message = str(event.get("error") or "TinyFish run failed")
                        break
                    elif ev_type in {"ERROR", "FAILED"}:
                        error_message = str(event.get("error") or event.get("message") or "TinyFish error")
                        break
    except httpx.TimeoutException:
        error_message = f"Timed out after {int(timeout_seconds)}s"
    except Exception as exc:
        error_message = str(exc)[:180]

    opportunities: List[Opportunity] = []
    if final_result is not None:
        raw_items = _extract_raw_items(final_result)
        for idx, item in enumerate(raw_items):
            opp = _normalize_opportunity(item, source_url=url, fallback_cat=category, idx=idx)
            if opp is not None:
                opportunities.append(opp)

    # If TinyFish queued/failed or yielded 0 items, extract directly from the live target URL
    if not opportunities:
        try:
            if on_event:
                await on_event(
                    {
                        "type": "PROGRESS",
                        "url": url,
                        "purpose": "TinyFish queue busy — extracting directly from live webpage...",
                    }
                )
            opportunities = await fetch_live_fallback(client, url, category, profile)
        except Exception as fb_exc:
            if not error_message:
                error_message = str(fb_exc)[:180]

    if opportunities:
        if on_event:
            await on_event(
                {
                    "type": "SOURCE_DONE",
                    "url": url,
                    "count": len(opportunities),
                    "streaming_url": streaming_url,
                }
            )
        return (
            SourceStatus(
                url=url,
                category=category,
                status="success",
                count=len(opportunities),
                streaming_url=streaming_url,
            ),
            opportunities,
        )

    err = error_message or "No opportunities found on page"
    if on_event:
        await on_event({"type": "SOURCE_ERROR", "url": url, "error": err})
    return (
        SourceStatus(
            url=url,
            category=category,
            status="failed",
            count=0,
            streaming_url=streaming_url,
            error=err[:180],
        ),
        [],
    )


async def discover_live_opportunities(
    targets: List[Tuple[str, str]],
    profile: UserProfile,
    on_event: Optional[EventCallback] = None,
) -> Tuple[List[SourceStatus], List[Opportunity]]:
    api_key = os.getenv("TINYFISH_API_KEY", "").strip()
    if not api_key:
        raise TinyFishConfigError("TINYFISH_API_KEY is not set in backend/.env")

    base_url = os.getenv("TINYFISH_BASE_URL", "https://agent.tinyfish.ai").strip()
    timeout_seconds = float(os.getenv("TINYFISH_TIMEOUT_SECONDS", "95"))
    queue_wait_seconds = float(os.getenv("TINYFISH_QUEUE_WAIT_SECONDS", "28"))
    semaphore = asyncio.Semaphore(2)

    async def _run_with_wall_timeout(client: httpx.AsyncClient, url: str, cat: str):
        async with semaphore:
            try:
                return await asyncio.wait_for(
                    fetch_source_with_tinyfish(
                        client=client,
                        url=url,
                        category=cat,
                        profile=profile,
                        api_key=api_key,
                        base_url=base_url,
                        timeout_seconds=timeout_seconds,
                        queue_wait_seconds=queue_wait_seconds,
                        on_event=on_event,
                    ),
                    timeout=timeout_seconds,
                )
            except asyncio.TimeoutError:
                # Last-chance live HTTP extraction if wall clock tripped mid-TinyFish run
                try:
                    fb_opps = await fetch_live_fallback(client, url, cat, profile)
                    if fb_opps:
                        if on_event:
                            await on_event({"type": "SOURCE_DONE", "url": url, "count": len(fb_opps)})
                        return (
                            SourceStatus(url=url, category=cat, status="success", count=len(fb_opps)),
                            fb_opps,
                        )
                except Exception:
                    pass
                err = f"Timed out after {int(timeout_seconds)}s"
                if on_event:
                    await on_event({"type": "SOURCE_ERROR", "url": url, "error": err})
                return (
                    SourceStatus(url=url, category=cat, status="failed", count=0, error=err),
                    [],
                )

    async with httpx.AsyncClient() as client:
        tasks = [_run_with_wall_timeout(client, url, cat) for url, cat in targets]
        results = await asyncio.gather(*tasks)

    statuses: List[SourceStatus] = []
    all_opportunities: List[Opportunity] = []
    seen_keys: set[Tuple[str, str]] = set()

    for status, opps in results:
        statuses.append(status)
        for opp in opps:
            dedup_key = (opp.title.lower().strip(), opp.application_url.strip())
            if dedup_key not in seen_keys:
                seen_keys.add(dedup_key)
                all_opportunities.append(opp)

    return statuses, all_opportunities
