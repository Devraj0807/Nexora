# PRD — OpportunityX: Backend, TinyFish Engine & AI Agent (Person A)

**Project:** OpportunityX (PromptWars — 90-Minute AI Buildathon)  
**Owner:** Person A (Backend & Agent Lead)  
**Companion Doc:** [PRD_FRONTEND.md](./PRD_FRONTEND.md) | **Overview:** [PRD.md](./PRD.md)

---

## 1. Scope & Ownership
Person A owns the server, **mandatory live TinyFish API** orchestration, data normalization, personalized ranking, and action-plan generation.

**Non-Negotiable Buildathon Rules:**
- Every discovered opportunity MUST come from a **real, live TinyFish API call** during execution.
- **Zero mocked responses, hardcoded opportunity lists, or fake extractions.**
- Isolate failures per target URL so one slow or blocked website never crashes `/api/discover`.

---

## 2. Tech Stack & Setup
- **Runtime:** Python (**FastAPI** + `httpx`/`asyncio`) or Node.js (**Express** / Next.js API Routes).
- **CORS:** Enable CORS for Frontend dev origin (e.g., `http://localhost:3000` or `http://localhost:5173`).
- **Environment Variables (`.env`):**
  - `TINYFISH_API_KEY=<organizer-provided-key>`
  - `LLM_API_KEY=<gemini-or-openai-key>` *(if ranking/planning uses a separate LLM from TinyFish)*
  - `PORT=8000`

---

## 3. Shared API Contract (Must Match Frontend 1:1)

### 3.1 `GET /api/health`
Returns server readiness and verifies `TINYFISH_API_KEY` is configured (without exposing the key).
```json
{ "status": "ok", "tinyfish_configured": true }
```

### 3.2 `POST /api/discover`
Runs live TinyFish navigation & extraction across curated high-signal sources (plus any `custom_urls` provided by the user) and ranks results against the user's profile.

**Request:**
```json
{
  "profile": {
    "skills": ["Python", "React", "AI/ML"],
    "interests": ["Agentic AI", "FinTech", "Open Source"],
    "categories": ["Hackathon", "Internship", "Grant"],
    "preferences": {
      "remote_only": true,
      "location": "Global",
      "paid_or_prize_only": false
    }
  },
  "custom_urls": []
}
```

**Response (`200 OK`):**
```json
{
  "run_id": "run_12345",
  "duration_ms": 14200,
  "sources_checked": [
    { "url": "https://devpost.com/hackathons", "status": "success", "count": 4 },
    { "url": "https://mlh.io/seasons/2026/events", "status": "success", "count": 3 }
  ],
  "opportunities": [
    {
      "id": "opp_1",
      "title": "Global Agentic AI Hackathon",
      "organizer": "Devpost Partner",
      "category": "Hackathon",
      "deadline": "2026-12-20",
      "deadline_raw": "Dec 20, 2026",
      "eligibility": "Students & solo builders worldwide",
      "reward": "$25,000 Prize Pool",
      "application_url": "https://...",
      "source_url": "https://devpost.com/hackathons",
      "match_score": 94,
      "match_reason": "Strong fit for your Python, React, and Agentic AI focus; remote-friendly.",
      "tags": ["AI", "Remote", "Web"]
    }
  ]
}
```
*(Optional upgrade if time permits: add `GET /api/discover/stream` via SSE to emit per-URL `navigating` / `extracting` / `done` events in real time.)*

### 3.3 `POST /api/plan`
Generates a personalized, actionable opportunity plan for one selected opportunity.

**Request:**
```json
{
  "profile": {
    "skills": ["Python", "React", "AI/ML"],
    "interests": ["Agentic AI"]
  },
  "opportunity": {
    "id": "opp_1",
    "title": "Global Agentic AI Hackathon",
    "organizer": "Devpost Partner",
    "category": "Hackathon",
    "deadline": "2026-12-20",
    "eligibility": "Students & solo builders worldwide",
    "reward": "$25,000 Prize Pool",
    "application_url": "https://..."
  }
}
```

**Response (`200 OK`):**
```json
{
  "opportunity_id": "opp_1",
  "summary": "High-fit AI hackathon where you can leverage Python + React to ship an agentic prototype.",
  "checklist": [
    { "step": "Verify team size & eligibility rules", "priority": "High" },
    { "step": "Outline 1-page architecture & TinyFish demo flow", "priority": "High" },
    { "step": "Prepare GitHub repo & 2-minute pitch video", "priority": "Medium" }
  ],
  "timeline": [
    { "when": "Today", "action": "Register on application portal & confirm rules" },
    { "when": "3 days before deadline", "action": "Freeze core prototype & record demo" },
    { "when": "Deadline day", "action": "Submit project & verify public links" }
  ],
  "tips": [
    "Highlight live autonomous web workflows to stand out in Agentic AI tracks."
  ]
}
```

---

## 4. Core Backend Requirements

### 4.1 Live TinyFish Source Strategy
- Maintain a curated map of **reliable, scrape-friendly target URLs** per category (`Hackathon`, `Internship`, `Scholarship`, `Grant`, `Startup Program`)—test each URL during Minutes 10–25 to confirm TinyFish extracts clean items quickly.
- Always allow `custom_urls` from the request so judges can test any live URL on the spot during Q&A.
- Run TinyFish requests **concurrently** (`asyncio.gather` / `Promise.allSettled`) with a per-source timeout (e.g., 20–30s) so total `/api/discover` response stays under ~35s.

### 4.2 Normalization & Guardrails
- Coerce missing fields safely (`deadline_raw: "Rolling"` or `"Not specified"`, `reward: "Not listed"`, `eligibility: "See application page"`).
- Deduplicate identical `application_url` or `title` entries across sources.
- Validate URLs so `application_url` and `source_url` are valid `http(s)://` links.

### 4.3 Personalized Ranking & Action Plan
- Score each opportunity (`0–100`) based on overlap with `skills`, `interests`, `categories`, and `preferences`.
- Sort `opportunities` descending by `match_score` before returning.
- Keep `/api/plan` prompt concise and fast (<5s) using structured JSON output.

---

## 5. Person A — 90-Minute Execution Checklist
- **0–10 min:** Lock API contract with Person B, set up repo/backend folder & `.env`.
- **10–25 min:** Verify 1st live TinyFish API call; pick 4–6 fast, reliable target URLs across categories.
- **25–50 min:** Implement `POST /api/discover` with concurrent TinyFish calls, per-source error isolation, and normalization.
- **50–65 min:** Implement ranking logic + `POST /api/plan` endpoint; test via `curl`/Swagger.
- **65–90 min:** Connect with Person B's frontend, test custom URLs & edge cases, verify zero mocked data, prepare live API proof for judges.
