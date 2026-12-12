import json
import os
import re
from datetime import date, datetime
from typing import List, Optional

import httpx

from models import (
    ChecklistItem,
    Opportunity,
    PlanOpportunityInput,
    PlanResponse,
    TimelineStep,
    UserProfile,
)


def _tokenize(items: List[str]) -> List[str]:
    tokens: List[str] = []
    for item in items:
        cleaned = item.strip().lower()
        if cleaned:
            tokens.append(cleaned)
    return tokens


def rank_opportunities(
    opportunities: List[Opportunity],
    profile: UserProfile,
) -> List[Opportunity]:
    """Score and sort live opportunities against the user's skills, interests, and preferences."""
    skills = _tokenize(profile.skills)
    interests = _tokenize(profile.interests)
    selected_cats = {c.strip().lower() for c in profile.categories if c.strip()}

    ranked: List[Opportunity] = []
    for opp in opportunities:
        searchable = " ".join(
            [
                opp.title,
                opp.organizer,
                opp.category,
                opp.eligibility,
                opp.reward,
                " ".join(opp.tags),
            ]
        ).lower()

        score = 45
        reasons: List[str] = []

        if not selected_cats or opp.category.lower() in selected_cats:
            score += 15
            if selected_cats:
                reasons.append(f"matches your {opp.category} focus")

        matched_skills = [s for s in skills if s in searchable]
        if matched_skills:
            score += min(20, len(matched_skills) * 8)
            reasons.append(f"aligns with skills ({', '.join(matched_skills[:3])})")

        matched_interests = [i for i in interests if i in searchable]
        if matched_interests:
            score += min(15, len(matched_interests) * 7)
            reasons.append(f"fits interests ({', '.join(matched_interests[:2])})")

        if profile.preferences.remote_only:
            if any(k in searchable for k in ("remote", "online", "virtual", "global", "worldwide", "anywhere")):
                score += 6
                reasons.append("remote/global friendly")
            else:
                score -= 5

        if profile.preferences.requires_paid_or_prize:
            reward_lower = opp.reward.lower()
            if any(k in reward_lower for k in ("$", "€", "£", "₹", "usd", "prize", "stipend", "grant", "paid", "funding")):
                score += 6
                reasons.append("includes monetary reward/funding")
            elif reward_lower in {"not listed", "n/a", ""}:
                score -= 6

        if opp.deadline:
            score += 3

        final_score = max(15, min(99, score))
        if reasons:
            reason_text = "; ".join(reasons).capitalize() + "."
        else:
            reason_text = f"Discovered live in {opp.category} matching general tech criteria."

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
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(url, json=payload, timeout=10.0)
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
