import json
import re
from html import unescape
from typing import List
from urllib.parse import urljoin, urlparse

import httpx

from models import Opportunity, UserProfile


def _clean_html_text(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw)
    text = unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def _unstop_type_from_url(url: str, fallback_cat: str) -> tuple[str, str]:
    lower = url.lower()
    if "internship" in lower or fallback_cat == "Internship":
        return "internships", "Internship"
    if "scholarship" in lower or fallback_cat == "Scholarship":
        return "scholarships", "Scholarship"
    if "competition" in lower or "grant" in lower or fallback_cat == "Grant":
        return "competitions", "Grant" if fallback_cat == "Grant" else "Hackathon"
    return "hackathons", "Hackathon"


def _format_unstop_prize(prizes: list) -> str:
    if not isinstance(prizes, list) or not prizes:
        return "Certificate / See Unstop page"
    first = prizes[0] if isinstance(prizes[0], dict) else {}
    cash = first.get("cash")
    currency = first.get("currencyCode") or "INR"
    others = str(first.get("others") or "").strip()
    if cash and others:
        return f"{currency} {cash:,} + {others[:60]}"
    if cash:
        return f"{currency} {cash:,} (1st prize)"
    if others:
        return others[:90]
    return "Prizes & Certificates"


async def _fetch_unstop_live(
    client: httpx.AsyncClient,
    url: str,
    fallback_cat: str,
    profile: UserProfile,
) -> List[Opportunity]:
    opp_type, category = _unstop_type_from_url(url, fallback_cat)
    endpoint = f"https://unstop.com/api/public/opportunity/search-result?opportunity={opp_type}&per_page=8"
    if profile.skills:
        # Try keyword-filtered search first, then unfiltered if empty
        q = " ".join(profile.skills[:2])
        resp = await client.get(
            f"{endpoint}&searchTerm={q}",
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=12.0,
        )
        items = resp.json().get("data", {}).get("data", []) if resp.status_code == 200 else []
        if not items:
            resp = await client.get(endpoint, headers={"User-Agent": "Mozilla/5.0"}, timeout=12.0)
            items = resp.json().get("data", {}).get("data", []) if resp.status_code == 200 else []
    else:
        resp = await client.get(endpoint, headers={"User-Agent": "Mozilla/5.0"}, timeout=12.0)
        items = resp.json().get("data", {}).get("data", []) if resp.status_code == 200 else []

    out: List[Opportunity] = []
    for idx, d in enumerate(items[:6]):
        title = str(d.get("title") or "").strip()
        if not title:
            continue
        pub = str(d.get("public_url") or "").lstrip("/")
        app_url = f"https://unstop.com/{pub}" if pub else url
        org = (d.get("organisation") or {}).get("name") or "Unstop Organizer"
        end_date = str(d.get("end_date") or "").strip()
        deadline = end_date[:10] if re.match(r"^\d{4}-\d{2}-\d{2}", end_date) else None
        regn = d.get("regnRequirements") or {}
        remain = str(regn.get("remain_days") or "").strip()
        deadline_raw = f"{remain} ({deadline})" if remain and deadline else (remain or deadline or "See Unstop")
        region = str(d.get("region") or "online").strip()
        elig = f"Open ({region}); see Unstop eligibility details"
        reward = _format_unstop_prize(d.get("prizes") or [])
        out.append(
            Opportunity(
                id=f"opp_unstop_{d.get('id', idx)}",
                title=title,
                organizer=str(org),
                category=category,
                deadline=deadline,
                deadline_raw=deadline_raw,
                eligibility=elig,
                reward=reward,
                application_url=app_url,
                source_url=url,
                tags=[category, region.capitalize(), "Unstop"],
            )
        )
    return out


async def _fetch_yc_rfs_live(client: httpx.AsyncClient, url: str) -> List[Opportunity]:
    resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"}, follow_redirects=True, timeout=12.0)
    if resp.status_code != 200:
        return []
    headings = re.findall(r'<h[23][^>]*>(.*?)</h[23]>', resp.text, re.S)
    out: List[Opportunity] = []
    for idx, raw_h in enumerate(headings):
        anchor_m = re.search(r'href="(#[^"]+)"', raw_h)
        title = _clean_html_text(raw_h)
        if not title or len(title) < 6 or title.lower().startswith(("winter ", "summer ", "spring ", "fall ")):
            continue
        anchor = anchor_m.group(1) if anchor_m else ""
        out.append(
            Opportunity(
                id=f"opp_yc_{idx}_{abs(hash(title)) % 100000}",
                title=f"YC RFS: {title}",
                organizer="Y Combinator",
                category="Startup Program",
                deadline=None,
                deadline_raw="Rolling",
                eligibility="Early-stage founders & builders worldwide",
                reward="YC standard deal ($500k investment)",
                application_url="https://www.ycombinator.com/apply",
                source_url=f"{url}{anchor}",
                tags=["Startup Program", "Y Combinator", "Funding"],
            )
        )
        if len(out) >= 6:
            break
    return out


async def _fetch_generic_live(
    client: httpx.AsyncClient,
    url: str,
    fallback_cat: str,
) -> List[Opportunity]:
    resp = await client.get(url, headers={"User-Agent": "Mozilla/5.0"}, follow_redirects=True, timeout=12.0)
    if resp.status_code != 200:
        return []

    html = resp.text
    out: List[Opportunity] = []

    # 1. Try JSON-LD structured data on the live page
    for block in re.findall(r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', html, re.S | re.I):
        try:
            parsed = json.loads(block.strip())
            nodes = parsed if isinstance(parsed, list) else [parsed]
            for idx, node in enumerate(nodes):
                if not isinstance(node, dict):
                    continue
                name = str(node.get("name") or node.get("title") or "").strip()
                if not name:
                    continue
                node_url = urljoin(url, str(node.get("url") or url))
                start = str(node.get("startDate") or node.get("validThrough") or "")[:10]
                out.append(
                    Opportunity(
                        id=f"opp_ld_{idx}_{abs(hash(name)) % 100000}",
                        title=name,
                        organizer=(node.get("organizer") or {}).get("name") if isinstance(node.get("organizer"), dict) else urlparse(url).netloc,
                        category=fallback_cat if fallback_cat != "Custom" else "Hackathon",
                        deadline=start if re.match(r"^\d{4}-\d{2}-\d{2}$", start) else None,
                        deadline_raw=start or "See page",
                        eligibility="See target page for eligibility",
                        reward="See listing details",
                        application_url=node_url,
                        source_url=url,
                        tags=[fallback_cat, urlparse(url).netloc],
                    )
                )
        except Exception:
            continue

    if out:
        return out[:6]

    # 2. Fallback to prominent links/headings on the live page
    links = re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, re.S | re.I)
    seen_titles: set[str] = set()
    for idx, (href, inner) in enumerate(links):
        title = _clean_html_text(inner)
        if len(title) < 12 or len(title) > 110:
            continue
        low = title.lower()
        if any(skip in low for skip in ("privacy", "terms", "cookie", "sign in", "log in", "login", "about us", "contact")):
            continue
        if not any(kw in low for kw in ("hack", "intern", "grant", "scholar", "fellow", "program", "apply", "challenge", "build", "ai", "startup", "award")):
            continue
        if low in seen_titles:
            continue
        seen_titles.add(low)
        out.append(
            Opportunity(
                id=f"opp_web_{idx}_{abs(hash(title)) % 100000}",
                title=title,
                organizer=urlparse(url).netloc,
                category=fallback_cat if fallback_cat != "Custom" else "Hackathon",
                deadline=None,
                deadline_raw="See page",
                eligibility="See target page for eligibility",
                reward="See listing details",
                application_url=urljoin(url, href),
                source_url=url,
                tags=[urlparse(url).netloc],
            )
        )
        if len(out) >= 5:
            break
    return out


async def fetch_live_fallback(
    client: httpx.AsyncClient,
    url: str,
    category: str,
    profile: UserProfile,
) -> List[Opportunity]:
    """Live HTTP extraction fallback used only when TinyFish's cloud browser queue times out."""
    lower = url.lower()
    if "unstop.com" in lower:
        items = await _fetch_unstop_live(client, url, category, profile)
        if items:
            return items
    if "ycombinator.com/rfs" in lower:
        items = await _fetch_yc_rfs_live(client, url)
        if items:
            return items
    return await _fetch_generic_live(client, url, category)
