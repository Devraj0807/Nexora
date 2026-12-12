from fastapi.testclient import TestClient

from main import app
from models import Opportunity, UserPreferences, UserProfile
from ranker import rank_opportunities
from sources import select_target_sources
from tinyfish_client import _extract_raw_items, _normalize_opportunity

client = TestClient(app)


def test_health_endpoint():
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "tinyfish_configured" in data


def test_source_selection():
    targets = select_target_sources(
        categories=["Hackathon", "Grant"],
        custom_urls=["example.com/fellowship"],
    )
    urls = [u for u, _ in targets]
    assert "https://example.com/fellowship" in urls
    assert any("mlh.io" in u or "unstop.com" in u or "ycombinator.com" in u for u in urls)


def test_flexible_tinyfish_aliases():
    payload = {"result": {"hackathons": [{"name": "Test Hack", "company": "Unstop", "prize": "INR 50,000", "apply_url": "/hack"}]}}
    raw = _extract_raw_items(payload)
    assert len(raw) == 1
    opp = _normalize_opportunity(raw[0], "https://unstop.com/hackathons", "Hackathon", 0)
    assert opp is not None
    assert opp.title == "Test Hack"
    assert opp.organizer == "Unstop"
    assert opp.reward == "INR 50,000"
    assert opp.application_url == "https://unstop.com/hack"


def test_extract_and_normalize():
    sample_tinyfish_payload = {
        "result": '```json\n{"opportunities": [{"title": "AI Buildathon", "organizer": "AIGloryThm", "category": "Hackathon", "deadline": "2026-12-20", "deadline_raw": "Dec 20, 2026", "eligibility": "Global builders", "reward": "$10,000", "application_url": "/apply", "tags": ["AI", "Agents"]}]}\n```'
    }
    raw_items = _extract_raw_items(sample_tinyfish_payload)
    assert len(raw_items) == 1
    opp = _normalize_opportunity(raw_items[0], "https://example.com/events", "Hackathon", 0)
    assert opp is not None
    assert opp.application_url == "https://example.com/apply"
    assert opp.source_url == "https://example.com/events"


def test_ranking():
    profile = UserProfile(
        skills=["Python", "React"],
        interests=["Agentic AI"],
        categories=["Hackathon"],
        preferences=UserPreferences(remote_only=True, paid_or_prize_only=True),
    )
    opps = [
        Opportunity(
            id="1",
            title="Python Agentic AI Hackathon",
            category="Hackathon",
            reward="$10,000 Prize",
            eligibility="Remote global students",
            application_url="https://example.com/1",
            source_url="https://example.com",
            tags=["Python", "Agentic AI"],
        ),
        Opportunity(
            id="2",
            title="Local Design Workshop",
            category="Scholarship",
            reward="Certificate",
            eligibility="In-person only",
            application_url="https://example.com/2",
            source_url="https://example.com",
            tags=["Design"],
        ),
    ]
    ranked = rank_opportunities(opps, profile)
    assert ranked[0].id == "1"
    assert ranked[0].match_score > ranked[1].match_score


def test_plan_endpoint():
    resp = client.post(
        "/api/plan",
        json={
            "profile": {
                "skills": ["Python", "FastAPI"],
                "interests": ["Agentic AI"],
                "categories": ["Hackathon"],
            },
            "opportunity": {
                "id": "opp_1",
                "title": "PromptWars Buildathon",
                "organizer": "AIGloryThm",
                "category": "Hackathon",
                "deadline": "2026-12-20",
                "eligibility": "Open to all builders",
                "reward": "$5,000",
                "application_url": "https://example.com/apply",
            },
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["opportunity_id"] == "opp_1"
    assert len(data["checklist"]) >= 3
    assert len(data["timeline"]) >= 3


def test_chat_endpoint():
    resp = client.post(
        "/api/chat",
        json={
            "message": "Soonest deadlines?",
            "history": [],
            "profile": {"skills": ["Python"], "interests": ["Agentic AI"]},
            "opportunities": [
                {
                    "id": "opp_1",
                    "title": "PromptWars Buildathon",
                    "organizer": "AIGloryThm",
                    "category": "Hackathon",
                    "deadline": "2026-12-20",
                    "deadline_raw": "Dec 20, 2026",
                    "eligibility": "Global builders",
                    "reward": "$5,000",
                    "application_url": "https://example.com/apply",
                    "source_url": "https://example.com",
                    "match_score": 92,
                    "match_reason": "Matches Python.",
                    "tags": ["AI"],
                }
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "PromptWars Buildathon" in data["reply"]
    assert "opp_1" in data["recommended_ids"]


if __name__ == "__main__":
    test_health_endpoint()
    test_source_selection()
    test_extract_and_normalize()
    test_flexible_tinyfish_aliases()
    test_ranking()
    test_plan_endpoint()
    test_chat_endpoint()
    print("ALL BACKEND CHECKS PASSED")
