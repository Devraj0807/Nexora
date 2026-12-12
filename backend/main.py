import asyncio
import json
import os
import re
import time
import uuid
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from models import (
    ChatRequest,
    ChatResponse,
    DiscoverRequest,
    DiscoverResponse,
    PlanRequest,
    PlanResponse,
    UserProfile,
)
from ranker import answer_chat, generate_action_plan, rank_opportunities
from sources import select_target_sources
from tinyfish_client import TinyFishConfigError, discover_live_opportunities

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

app = FastAPI(
    title="OpportunityX Backend",
    description="Autonomous Opportunity Discovery Agent powered by live TinyFish API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check():
    tinyfish_key = os.getenv("TINYFISH_API_KEY", "").strip()
    gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
    return {
        "status": "ok",
        "tinyfish_configured": bool(tinyfish_key),
        "llm_configured": bool(gemini_key),
    }


@app.post("/api/discover", response_model=DiscoverResponse)
async def discover_opportunities(req: DiscoverRequest):
    profile = req.profile
    assert profile is not None
    targets = select_target_sources(
        categories=profile.categories,
        custom_urls=req.custom_urls,
    )
    if not targets:
        raise HTTPException(
            status_code=400,
            detail="No valid target URLs or categories provided.",
        )

    start = time.perf_counter()
    try:
        sources_checked, raw_opportunities = await discover_live_opportunities(
            targets=targets,
            profile=profile,
        )
    except TinyFishConfigError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    ranked = rank_opportunities(raw_opportunities, profile)
    duration_ms = int((time.perf_counter() - start) * 1000)

    return DiscoverResponse(
        run_id=f"run_{uuid.uuid4().hex[:8]}",
        duration_ms=duration_ms,
        sources_checked=sources_checked,
        opportunities=ranked,
    )


@app.post("/api/discover/stream")
async def discover_opportunities_stream(req: DiscoverRequest):
    """SSE endpoint that streams live TinyFish progress events and final ranked results."""
    profile = req.profile
    assert profile is not None
    targets = select_target_sources(
        categories=profile.categories,
        custom_urls=req.custom_urls,
    )
    if not targets:
        raise HTTPException(
            status_code=400,
            detail="No valid target URLs or categories provided.",
        )

    async def event_generator():
        queue: asyncio.Queue = asyncio.Queue()

        async def on_event(ev: dict):
            await queue.put(ev)

        async def runner():
            start = time.perf_counter()
            try:
                sources_checked, raw_opportunities = await discover_live_opportunities(
                    targets=targets,
                    profile=profile,
                    on_event=on_event,
                )
                ranked = rank_opportunities(raw_opportunities, profile)
                duration_ms = int((time.perf_counter() - start) * 1000)
                final_payload = DiscoverResponse(
                    run_id=f"run_{uuid.uuid4().hex[:8]}",
                    duration_ms=duration_ms,
                    sources_checked=sources_checked,
                    opportunities=ranked,
                ).model_dump()
                await queue.put({"type": "RESULT", "data": final_payload})
            except TinyFishConfigError as exc:
                await queue.put({"type": "FATAL_ERROR", "error": str(exc)})
            finally:
                await queue.put(None)

        task = asyncio.create_task(runner())
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                yield f"data: {json.dumps(item)}\n\n"
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.post("/api/plan", response_model=PlanResponse)
async def create_action_plan(req: PlanRequest):
    return await generate_action_plan(req.profile, req.opportunity)


@app.post("/api/chat", response_model=ChatResponse)
async def chat_with_assistant(req: ChatRequest):
    opportunities = req.opportunities
    discovered_payload = None
    profile = req.profile or UserProfile()

    q_lower = req.message.lower()
    q_words = set(re.findall(r"[a-z0-9]+", q_lower))
    is_greeting = bool(q_words & {"hi", "hii", "hiii", "hello", "hey", "yo", "sup"}) and len(q_words) <= 4
    urls_in_msg = re.findall(r"https?://[^\s]+", req.message)

    # Also resolve well-known site mentions or explicit search requests in chat
    if "unstop" in q_lower and not any("unstop.com" in u for u in urls_in_msg):
        if "internship" in q_lower:
            urls_in_msg.append("https://unstop.com/internships")
        elif "scholarship" in q_lower:
            urls_in_msg.append("https://unstop.com/scholarships")
        else:
            urls_in_msg.append("https://unstop.com/hackathons")

    wants_live_fetch = bool(
        urls_in_msg
        or (not opportunities and not is_greeting)
        or any(verb in q_lower for verb in ("find ", "search ", "fetch ", "scan ", "discover ", "check ", "get me "))
    )

    if wants_live_fetch:
        # Infer categories from chat message if user asks for a specific type
        inferred_cats = list(profile.categories)
        for cat in ("Hackathon", "Internship", "Scholarship", "Grant", "Startup Program"):
            if cat.lower() in q_lower and cat not in inferred_cats:
                inferred_cats.insert(0, cat)

        targets = select_target_sources(
            categories=inferred_cats,
            custom_urls=urls_in_msg,
            max_curated=2 if not urls_in_msg else 1,
        )
        if urls_in_msg:
            targets = [(u, c) for u, c in targets if u in urls_in_msg or c == "Custom"] or targets[:2]

        if targets:
            start = time.perf_counter()
            try:
                sources_checked, raw_opps = await discover_live_opportunities(
                    targets=targets,
                    profile=profile,
                )
                ranked = rank_opportunities(raw_opps, profile)
                duration_ms = int((time.perf_counter() - start) * 1000)
                if ranked or sources_checked:
                    opportunities = ranked
                    discovered_payload = DiscoverResponse(
                        run_id=f"run_{uuid.uuid4().hex[:8]}",
                        duration_ms=duration_ms,
                        sources_checked=sources_checked,
                        opportunities=ranked,
                    )
            except TinyFishConfigError as exc:
                raise HTTPException(status_code=503, detail=str(exc)) from exc

    res = await answer_chat(
        message=req.message,
        history=req.history,
        profile=profile,
        opportunities=opportunities,
    )
    res.discovered = discovered_payload
    return res


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
