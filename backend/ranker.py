import json
import os
import re
from datetime import date, datetime
from typing import List, Optional

import httpx

from models import (
    ChatMessage,
    ChatResponse,
    ChecklistItem,
    Opportunity,
    PlanOpportunityInput,
    PlanResponse,
    TimelineStep,
    UserProfile,
)


SYNONYMS: dict[str, tuple[str, ...]] = {
    "ai": ("artificial intelligence", "machine learning", "ml", "llm", "genai", "agentic", "deep learning"),
    "ml": ("machine learning", "ai", "artificial intelligence", "data science", "deep learning"),
    "ai/ml": ("ai", "ml", "machine learning", "artificial intelligence", "llm", "genai", "agentic"),
    "agentic": ("agent", "agents", "autonomous", "llm", "ai"),
    "react": ("frontend", "next.js", "nextjs", "javascript", "typescript", "web"),
    "python": ("fastapi", "django", "flask", "ai", "ml", "data"),
    "web": ("frontend", "backend", "full-stack", "fullstack", "react", "node"),
    "startup": ("founder", "venture", "accelerator", "incubator", "seed"),
}


def _tokenize(items: List[str]) -> List[str]:
    tokens: List[str] = []
    for item in items:
        cleaned = item.strip().lower()
        if cleaned:
            tokens.append(cleaned)
    return tokens


def _expand_terms(raw_terms: List[str]) -> List[str]:
    expanded: List[str] = []
    seen: set[str] = set()
    for term in raw_terms:
        for part in [term, *re.split(r"[\s/,+|]+", term)]:
            p = part.strip().lower()
            if len(p) >= 2 and p not in seen:
                seen.add(p)
                expanded.append(p)
            for syn in SYNONYMS.get(p, ()):
                if syn not in seen:
                    seen.add(syn)
                    expanded.append(syn)
    return expanded


def rank_opportunities(
    opportunities: List[Opportunity],
    profile: UserProfile,
) -> List[Opportunity]:
    """Score and sort live opportunities against the user's skills, interests, and preferences."""
    raw_skills = _tokenize(profile.skills)
    raw_interests = _tokenize(profile.interests)
    skill_terms = _expand_terms(raw_skills)
    interest_terms = _expand_terms(raw_interests)
    selected_cats = {c.strip().lower() for c in profile.categories if c.strip()}

    ranked: List[Opportunity] = []
    for opp in opportunities:
        title_tags = " ".join([opp.title, " ".join(opp.tags)]).lower()
        body = " ".join([opp.organizer, opp.category, opp.eligibility, opp.reward]).lower()
        searchable = f"{title_tags} {body}"

        score = 40
        reasons: List[str] = []

        if not selected_cats or opp.category.lower() in selected_cats:
            score += 20
            if selected_cats:
                reasons.append(f"matches your {opp.category} focus")

        matched_skills = [
            s for s in raw_skills
            if s in searchable or any(t in searchable for t in _expand_terms([s]))
        ]
        title_skill_hits = sum(1 for t in skill_terms if t in title_tags)
        body_skill_hits = sum(1 for t in skill_terms if t in body and t not in title_tags)
        if matched_skills or title_skill_hits or body_skill_hits:
            score += min(24, title_skill_hits * 10 + body_skill_hits * 5)
            label = ", ".join(matched_skills[:3]) if matched_skills else "related tech stack"
            reasons.append(f"aligns with skills ({label})")

        matched_interests = [
            i for i in raw_interests
            if i in searchable or any(t in searchable for t in _expand_terms([i]))
        ]
        title_int_hits = sum(1 for t in interest_terms if t in title_tags)
        body_int_hits = sum(1 for t in interest_terms if t in body and t not in title_tags)
        if matched_interests or title_int_hits or body_int_hits:
            score += min(16, title_int_hits * 8 + body_int_hits * 4)
            label = ", ".join(matched_interests[:2]) if matched_interests else "domain focus"
            reasons.append(f"fits interests ({label})")

        if profile.preferences.remote_only:
            if any(k in searchable for k in ("remote", "online", "virtual", "global", "worldwide", "anywhere")):
                score += 6
                reasons.append("remote/online friendly")
            else:
                score -= 5

        if profile.preferences.location and profile.preferences.location.strip().lower() not in {"", "global", "worldwide", "any"}:
            loc = profile.preferences.location.strip().lower()
            if loc in searchable or "global" in searchable or "online" in searchable:
                score += 5
                reasons.append(f"available in {profile.preferences.location}")

        if profile.preferences.requires_paid_or_prize:
            reward_lower = opp.reward.lower()
            if any(k in reward_lower for k in ("$", "€", "£", "₹", "inr", "usd", "prize", "stipend", "grant", "paid", "funding")):
                score += 6
                reasons.append("includes monetary reward/funding")
            elif reward_lower in {"not listed", "n/a", ""}:
                score -= 6

        days_left = _days_until(opp.deadline)
        if days_left is not None:
            if days_left < 0:
                score -= 25
                reasons.append("deadline may have passed")
            elif days_left <= 14:
                score += 6
                reasons.append(f"upcoming deadline ({days_left}d left)")
            else:
                score += 3

        final_score = max(15, min(99, score))
        if reasons:
            reason_text = "; ".join(reasons).capitalize() + "."
        else:
            reason_text = f"Discovered live in {opp.category} matching general criteria."

        opp_copy = opp.model_copy(
            update={
                "match_score": final_score,
                "match_reason": reason_text,
            }
        )
        ranked.append(opp_copy)

    ranked.sort(key=lambda o: o.match_score, reverse=True)
    return ranked


def _days_until(deadline_str: Optional[str]) -> Optional[int]:
    if not deadline_str:
        return None
    try:
        target = datetime.strptime(deadline_str[:10], "%Y-%m-%d").date()
        return (target - date.today()).days
    except ValueError:
        return None


def _build_deterministic_plan(
    profile: UserProfile,
    opp: PlanOpportunityInput,
) -> PlanResponse:
    skills_str = ", ".join(profile.skills[:4]) if profile.skills else "your core technical skills"
    days_left = _days_until(opp.deadline)
    deadline_label = opp.deadline_raw or opp.deadline or "the listed deadline"

    if days_left is not None and days_left <= 3:
        urgency = f"Urgent ({max(days_left, 0)} day(s) left until {deadline_label})"
    elif days_left is not None:
        urgency = f"{days_left} days remaining until {deadline_label}"
    else:
        urgency = f"Deadline: {deadline_label}"

    summary = (
        f"{opp.title} ({opp.category} by {opp.organizer}) — {urgency}. "
        f"Position your application around {skills_str} and verify eligibility ({opp.eligibility})."
    )

    cat_lower = opp.category.lower()
    if "hackathon" in cat_lower:
        checklist = [
            ChecklistItem(step=f"Confirm eligibility ({opp.eligibility}) and register on the portal", priority="High"),
            ChecklistItem(step=f"Scope a buildable MVP showcasing {skills_str}", priority="High"),
            ChecklistItem(step="Set up GitHub repo, README, and 2-minute live demo flow", priority="Medium"),
            ChecklistItem(step="Review judging criteria & prize tracks before submission", priority="Medium"),
        ]
    elif "internship" in cat_lower:
        checklist = [
            ChecklistItem(step=f"Tailor resume top section to highlight {skills_str}", priority="High"),
            ChecklistItem(step=f"Verify eligibility ({opp.eligibility}) & work authorization", priority="High"),
            ChecklistItem(step="Prepare 2 concise project links demonstrating live execution", priority="Medium"),
            ChecklistItem(step="Submit application and follow up with a short outreach note", priority="Low"),
        ]
    else:
        checklist = [
            ChecklistItem(step=f"Verify eligibility criteria: {opp.eligibility}", priority="High"),
            ChecklistItem(step=f"Draft concise narrative linking {skills_str} to program goals", priority="High"),
            ChecklistItem(step="Gather supporting links (portfolio, GitHub, pitch/proposal)", priority="Medium"),
            ChecklistItem(step=f"Double-check required documents before {deadline_label}", priority="Medium"),
        ]

    if days_left is not None and days_left <= 4:
        timeline = [
            TimelineStep(when="Today", action=f"Register & review full requirements at {opp.application_url or 'application link'}"),
            TimelineStep(when="Within 24–48 hrs", action="Draft core submission / prototype and validate requirements"),
            TimelineStep(when=f"Before {deadline_label}", action="Final QA check and submit at least 3 hours early"),
        ]
    else:
        timeline = [
            TimelineStep(when="Day 1 (Today)", action="Bookmark application portal, confirm eligibility, and outline submission"),
            TimelineStep(when="Midway before deadline", action=f"Complete primary deliverables highlighting {skills_str}"),
            TimelineStep(when=f"1–2 days before {deadline_label}", action="Polish materials, test public links, and submit early"),
        ]

    tips = [
        f"Target reward/outcome: {opp.reward}.",
        "Keep all shared links (GitHub, demo, portfolio) public and verifiable.",
    ]
    if profile.interests:
        tips.append(f"Frame your submission around your interest in {', '.join(profile.interests[:2])}.")

    return PlanResponse(
        opportunity_id=opp.id,
        summary=summary,
        checklist=checklist,
        timeline=timeline,
        tips=tips,
    )


async def _try_gemini_plan(
    api_key: str,
    profile: UserProfile,
    opp: PlanOpportunityInput,
) -> Optional[PlanResponse]:
    prompt = (
        "You are OpportunityX, an action-planning career & hackathon strategist. "
        f"User skills: {', '.join(profile.skills) or 'General Tech'}. "
        f"User interests: {', '.join(profile.interests) or 'Innovation'}. "
        f"Opportunity: {opp.title} | Category: {opp.category} | Organizer: {opp.organizer} | "
        f"Deadline: {opp.deadline_raw or opp.deadline or 'Not specified'} | "
        f"Eligibility: {opp.eligibility} | Reward: {opp.reward}.\n"
        "Return ONLY valid JSON with keys: "
        '{"summary": str, "checklist": [{"step": str, "priority": "High"|"Medium"|"Low"}], '
        '"timeline": [{"when": str, "action": str}], "tips": [str]}. '
        "Include 3-4 checklist items, 3 timeline steps, and 2 concise tips."
    )
    model = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(url, json=payload, timeout=15.0)
        if resp.status_code != 200:
            return None
        data = resp.json()
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        cleaned = re.sub(r"^```(?:json)?|```$", "", raw_text.strip(), flags=re.IGNORECASE).strip()
        parsed = json.loads(cleaned)
        return PlanResponse(
            opportunity_id=opp.id,
            summary=parsed["summary"],
            checklist=[ChecklistItem(**c) for c in parsed["checklist"]],
            timeline=[TimelineStep(**t) for t in parsed["timeline"]],
            tips=[str(t) for t in parsed.get("tips", [])],
        )
    except Exception:
        return None


async def generate_action_plan(
    profile: UserProfile,
    opp: PlanOpportunityInput,
) -> PlanResponse:
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        llm_plan = await _try_gemini_plan(gemini_key, profile, opp)
        if llm_plan is not None:
            return llm_plan

    return _build_deterministic_plan(profile, opp)


async def _try_gemini_chat(
    api_key: str,
    message: str,
    history: List[ChatMessage],
    profile: Optional[UserProfile],
    opportunities: List[Opportunity],
) -> Optional[ChatResponse]:
    opp_context = [
        {
            "id": o.id,
            "title": o.title,
            "organizer": o.organizer,
            "category": o.category,
            "deadline": o.deadline_raw or o.deadline or "Not specified",
            "eligibility": o.eligibility,
            "reward": o.reward,
            "match_score": o.match_score,
            "application_url": o.application_url,
        }
        for o in opportunities[:15]
    ]
    profile_ctx = profile.model_dump() if profile else {}
    history_ctx = [{"role": h.role, "content": h.content} for h in history[-6:]]

    prompt = (
        "You are OpportunityX AI, a concise, helpful assistant inside an opportunity discovery dashboard. "
        "Answer ONLY using the provided live TinyFish-discovered opportunities and user profile—never invent fake opportunities or deadlines. "
        f"User profile: {json.dumps(profile_ctx)}\n"
        f"Live discovered opportunities: {json.dumps(opp_context)}\n"
        f"Recent conversation: {json.dumps(history_ctx)}\n"
        f"User question: {message}\n"
        'Return ONLY valid JSON: {"reply": string, "recommended_ids": [string]} '
        "(include up to 3 relevant opportunity IDs in recommended_ids if applicable)."
    )
    model = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest").strip()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(url, json=payload, timeout=15.0)
        if resp.status_code != 200:
            return None
        raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        cleaned = re.sub(r"^```(?:json)?|```$", "", raw_text.strip(), flags=re.IGNORECASE).strip()
        parsed = json.loads(cleaned)
        valid_ids = {o.id for o in opportunities}
        rec_ids = [str(i) for i in parsed.get("recommended_ids", []) if str(i) in valid_ids][:3]
        return ChatResponse(reply=str(parsed["reply"]), recommended_ids=rec_ids)
    except Exception:
        return None


def _build_grounded_chat_reply(
    message: str,
    profile: Optional[UserProfile],
    opportunities: List[Opportunity],
) -> ChatResponse:
    q = message.strip().lower()
    words = set(re.findall(r"[a-z0-9]+", q))

    if words & {"hi", "hii", "hiii", "hello", "hey", "yo", "sup"} and len(words) <= 4:
        skills_note = (
            f" I see your skills ({', '.join(profile.skills[:4])})."
            if profile and profile.skills
            else ""
        )
        if opportunities:
            return ChatResponse(
                reply=(
                    f"Hey!{skills_note} I currently have {len(opportunities)} live opportunities from TinyFish loaded. "
                    "Ask me about the best match, soonest deadlines, rewards, or eligibility!"
                ),
                recommended_ids=[o.id for o in opportunities[:2]],
            )
        return ChatResponse(
            reply=(
                f"Hey!{skills_note} Click 'Discover Opportunities' on the left (or paste a URL in Judge's Challenge) "
                "to run a live TinyFish scan—once results load, I can rank matches, compare deadlines, and highlight rewards."
            ),
            recommended_ids=[],
        )

    if not opportunities:
        skills_note = (
            f" for your skills ({', '.join(profile.skills[:4])})"
            if profile and profile.skills
            else ""
        )
        return ChatResponse(
            reply=(
                f"No live opportunities are loaded yet{skills_note}. "
                "Click 'Discover Opportunities' in the left panel (or paste a URL in Judge's Challenge) "
                "to run the live TinyFish agent first—then ask me to compare deadlines, rewards, or best matches!"
            ),
            recommended_ids=[],
        )

    if any(w in q for w in ("deadline", "soon", "urgent", "due", "when")):
        dated = [
            (o, _days_until(o.deadline))
            for o in opportunities
        ]
        dated.sort(key=lambda pair: (pair[1] is None, pair[1] if pair[1] is not None else 9999, -pair[0].match_score))
        top = [o for o, _ in dated[:3]]
        lines = [
            f"• {o.title} ({o.category}) — Deadline: {o.deadline_raw or o.deadline or 'Not specified'} | Match: {o.match_score}%"
            for o in top
        ]
        return ChatResponse(
            reply="Here are the most urgent / upcoming deadlines from your live scan:\n" + "\n".join(lines),
            recommended_ids=[o.id for o in top],
        )

    if any(w in q for w in ("reward", "prize", "money", "paid", "stipend", "grant", "funding")):
        rewarded = sorted(
            opportunities,
            key=lambda o: (
                0 if any(k in o.reward.lower() for k in ("$", "€", "£", "₹", "prize", "grant", "stipend", "funding", "investment")) else 1,
                -o.match_score,
            ),
        )[:3]
        lines = [
            f"• {o.title} — Reward: {o.reward} | Match: {o.match_score}%"
            for o in rewarded
        ]
        return ChatResponse(
            reply="Top opportunities with listed rewards/funding from your live scan:\n" + "\n".join(lines),
            recommended_ids=[o.id for o in rewarded],
        )

    query_terms = [t for t in re.findall(r"[a-z0-9+#.-]{2,}", q) if t not in {"what", "which", "best", "for", "with", "that", "this", "show", "tell", "about", "find", "the", "and", "are", "have", "any"}]
    scored: List[tuple[int, Opportunity]] = []
    for o in opportunities:
        blob = " ".join([o.title, o.organizer, o.category, o.eligibility, o.reward, " ".join(o.tags)]).lower()
        hits = sum(1 for term in query_terms if term in blob)
        scored.append((hits * 25 + o.match_score, o))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    top = [o for _, o in scored[:3]]
    lines = [
        f"• {o.title} ({o.match_score}% match) — {o.category} by {o.organizer} | Deadline: {o.deadline_raw} | {o.reward}"
        for o in top
    ]
    return ChatResponse(
        reply="Based on your live TinyFish results, here are the strongest matches:\n" + "\n".join(lines) + "\n\nClick any item below to open its Action Plan.",
        recommended_ids=[o.id for o in top],
    )


async def answer_chat(
    message: str,
    history: List[ChatMessage],
    profile: Optional[UserProfile],
    opportunities: List[Opportunity],
) -> ChatResponse:
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini_key:
        llm_reply = await _try_gemini_chat(gemini_key, message, history, profile, opportunities)
        if llm_reply is not None:
            return llm_reply

    return _build_grounded_chat_reply(message, profile, opportunities)
