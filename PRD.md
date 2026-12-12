# Product Requirements Document (PRD): OpportunityX
**The Autonomous Opportunity Discovery Agent**

**Event:** PromptWars — 90-Minute AI Buildathon (AIGloryThm / Thoughtworks Technologies)  
**Problem Statement:** 03 — OpportunityX (Agentic AI | Web Automation | Productivity)  
**Constraint:** 90-minute hard deadline, **mandatory live TinyFish API integration** (no mocked/hardcoded results).

> **Split Workstream PRDs (2-Person Team):**
> - **Person A (Backend, TinyFish Engine & AI Agent):** [PRD_BACKEND.md](./PRD_BACKEND.md)
> - **Person B (Frontend Dashboard, Live UX & Demo Flow):** [PRD_FRONTEND.md](./PRD_FRONTEND.md)

---

## 1. Executive Summary
Students, builders, and early-stage founders miss high-value internships, hackathons, scholarships, grants, and startup programs because opportunities are scattered across dozens of websites with inconsistent formats, hidden eligibility criteria, and shifting deadlines.

**OpportunityX** is an autonomous AI agent that uses **TinyFish** to navigate live opportunity websites in real time, extract structured details (deadlines, eligibility, rewards, and direct application links), rank them against a user's profile (interests, skills, and preferences), and generate personalized, actionable opportunity plans.

---

## 2. Core Objectives & Success Criteria
1. **Live Web Discovery (Mandatory TinyFish):** TinyFish must perform actual live web navigation and extraction on real target URLs—zero hardcoded or mocked datasets.
2. **Structured Extraction:** Convert unstructured web pages into clean, comparable opportunity cards containing:
   - Title & Organizer
   - Category (Internship, Hackathon, Scholarship, Grant, Startup Program)
   - Deadline (with urgency indicator)
   - Eligibility criteria
   - Rewards / Stipend / Prize pool
   - Direct application URL
3. **Personalized Ranking:** Score and rank discovered opportunities based on user-provided skills, interests, location/remote preference, and career stage.
4. **Actionable Opportunity Plans:** Generate a tailored next-step plan for top-ranked opportunities (e.g., checklist, timeline, prep tips, and key requirements).
5. **90-Minute Buildability:** Architecture must be lean, fast to demo, and resilient to live web latency.

---

## 3. Target Users
- **Students & Recent Graduates:** Looking for internships, hackathons, and scholarships.
- **Indie Hackers & Early-Stage Founders:** Looking for grants, accelerators, and startup programs.

---

## 4. Functional Requirements

### 4.1 User Profile & Preferences Input
- **Inputs:**
  - Skills / Tech Stack (e.g., `Python, React, AI/ML`)
  - Interests / Domains (e.g., `Agentic AI, FinTech, Open Source`)
  - Opportunity Types (multi-select: `Hackathons`, `Internships`, `Scholarships`, `Grants`, `Startup Programs`)
  - Preferences (e.g., `Remote`, `Paid / Prize-bearing`, `Global / India / US`)
- **Quick-Start Presets:** 1-click sample profiles (e.g., *"AI/ML Student"*, *"Early-Stage Founder"*) for fast live demoing.

### 4.2 Live Discovery & Extraction Engine (TinyFish)
- **Trigger:** User clicks **"Discover Opportunities"** (or enters custom target URLs / categories).
- **Execution:**
  - Backend dispatches live TinyFish web-automation/extraction tasks to curated, high-signal opportunity sources (e.g., Devpost, MLH, YC/startup grant pages, scholarship/internship boards, or user-supplied URLs).
  - Streams or displays live progress status so judges can see TinyFish actively navigating and extracting in real time.
- **Extracted Schema (JSON):**
  ```json
  {
    "title": "string",
    "organizer": "string",
    "category": "Hackathon | Internship | Scholarship | Grant | Startup Program",
    "deadline": "string (ISO date or raw text)",
    "eligibility": "string",
    "reward": "string",
    "application_url": "string (URL)",
    "source_url": "string (URL)"
  }
  ```

### 4.3 Personalized Ranking & Matching
- **Scoring:** Rank extracted opportunities against the user's profile (0–100% match score) with a brief **Match Reason** explaining why it fits (e.g., *"Matches your Python & AI/ML skills; remote-friendly"*).
- **Filtering & Sorting:** Filter by category, sort by Match Score or Deadline.

### 4.4 Actionable Opportunity Plan Generator
- Clicking **"Generate Action Plan"** on any opportunity produces:
  - **Preparation Checklist** (e.g., resume/portfolio updates, team formation, pitch deck, eligibility verification).
  - **Milestone Timeline** working backward from the extracted deadline.
  - **Quick-Apply Summary** with the direct application link.

---

## 5. Non-Functional Requirements (Buildathon-Ready)
- **Live Demo Reliability:** Handle slow or failing target sites gracefully (timeouts, per-source error isolation so one failed site doesn't break the whole run).
- **Transparency:** Clearly display the live `source_url` and TinyFish extraction status to prove authenticity.
- **Speed:** Target end-to-end discovery + ranking in under 30–45 seconds using parallel TinyFish calls where possible.

---

## 6. Proposed Tech Stack (90-Minute Scope)
- **Frontend:** Next.js / React + Tailwind CSS (clean, dark-mode-ready dashboard with live status feed, ranked opportunity cards, and action-plan drawer).
- **Backend:** FastAPI (Python) or Next.js API Routes.
- **Web Automation (Mandatory):** **TinyFish API** (using organizer-provided API key via `.env`).
- **LLM / Ranking & Planning:** Gemini / OpenAI (or TinyFish's built-in structured extraction + lightweight LLM scoring/planning).

---

## 7. 90-Minute Execution Plan
| Phase | Time | Milestone |
|---|---|---|
| **1. Setup & TinyFish Verification** | 0–15 min | Scaffold project, configure `.env` with TinyFish API key, run 1st live TinyFish extraction test. |
| **2. Core Backend Pipeline** | 15–45 min | Build `/api/discover` (parallel TinyFish extraction) + `/api/plan` (ranking & action plan generation). |
| **3. Frontend Dashboard** | 45–75 min | Build Profile input, Live Discovery progress indicator, Ranked Opportunity Cards, and Action Plan view. |
| **4. End-to-End Test & Polish** | 75–90 min | Test live demo flow end-to-end, verify zero mocked data, prepare 2-minute pitch & live demo. |
