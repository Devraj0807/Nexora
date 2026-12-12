# PRD — OpportunityX: Frontend Dashboard, Live UX & Demo Flow (Person B)

**Project:** OpportunityX (PromptWars — 90-Minute AI Buildathon)  
**Owner:** Person B (Frontend & UX/Demo Lead)  
**Companion Doc:** [PRD_BACKEND.md](./PRD_BACKEND.md) | **Overview:** [PRD.md](./PRD.md)

---

## 1. Scope & Ownership
Person B owns the web UI, user profile & preset controls, live TinyFish progress visualization, ranked opportunity feed, filtering/sorting, action-plan drawer, and final 2-minute demo script.

**Non-Negotiable Buildathon Rules:**
- **Zero mocked or hardcoded results in the final build.** While building the UI in Minutes 10–55, type everything against the locked JSON contract in [PRD_BACKEND.md](./PRD_BACKEND.md), and switch completely to the live backend API by Minute 65.
- Visually surface **live TinyFish execution status** and **`source_url` links** so judges immediately see real-time web discovery in action.

---

## 2. Tech Stack & Setup
- **Framework:** React (Vite or Next.js) + Tailwind CSS + Lucide icons.
- **Environment Variable:** `VITE_API_BASE_URL=http://localhost:8000` (or `NEXT_PUBLIC_API_BASE_URL`).
- **Design Direction:** Clean, high-contrast modern dashboard (dark mode default) that looks crisp on a projector during the final demo.

---

## 3. UI Views & Functional Requirements

### 3.1 Profile & Discovery Controls (Left Sidebar or Top Panel)
- **Quick-Start Demo Presets (1-click fill):**
  - *"AI/ML Student"* (`Python, React, AI/ML` | `Hackathon, Internship`)
  - *"Early-Stage Founder"* (`LLM Agents, SaaS, Go-to-Market` | `Grant, Startup Program`)
  - *"Research & Scholarships"* (`Data Science, Climate Tech` | `Scholarship, Grant`)
- **Editable Inputs:**
  - Skills (tag input / comma-separated)
  - Interests (tag input / comma-separated)
  - Opportunity Categories (multi-select chips: `Hackathon`, `Internship`, `Scholarship`, `Grant`, `Startup Program`)
  - Preferences (`Remote Only` toggle, `Location` input, `Paid / Prize Only` toggle)
  - Optional **Custom Target URLs** input (lets user or judge paste a live URL for TinyFish to inspect)
- **Primary CTA:** **"Discover Opportunities (Live via TinyFish)"** button with loading state.

### 3.2 Live Agent Activity Feed (Trust & Transparency)
- Shown while `POST /api/discover` is running (and collapsible as a run summary afterward):
  - Displays active status (*"TinyFish Agent navigating live web sources..."*).
  - Once complete, renders `sources_checked` badges showing each `url`, `status` (`success` / `failed`), and extracted `count`, plus `duration_ms`.
  - Clearly handles partial source failures without hiding successful results.

### 3.3 Ranked Opportunity Feed (Main Area)
- **Filter & Sort Bar:**
  - Category filter tabs (`All`, `Hackathon`, `Internship`, `Scholarship`, `Grant`, `Startup Program`).
  - Sort dropdown (`Highest Match Score`, `Soonest Deadline`).
  - Search box (keyword filter across title/organizer/eligibility).
- **Opportunity Card Layout:**
  - **Match Score Badge:** e.g., `94% Match` (color-coded: green ≥80, amber 60–79, slate <60).
  - **Category Pill** + **Deadline Badge** (handles ISO dates and raw text like `"Rolling"` safely).
  - **Title** & **Organizer**.
  - **Match Reason:** 1-line explanation from backend (`match_reason`).
  - **Key Details:** Eligibility snippet & Reward/Prize/Stipend.
  - **Actions:**
    - **"Apply Now"** (opens `application_url` in new tab).
    - **"Source"** (opens `source_url` in new tab as live extraction proof).
    - **"Generate Action Plan"** (triggers `POST /api/plan` and opens the Action Plan Drawer).

### 3.4 Action Plan Drawer / Modal
- Opens when clicking **"Generate Action Plan"** on any card.
- Shows loading skeleton while `POST /api/plan` runs.
- Displays:
  - Opportunity title, deadline, and direct **Apply** link.
  - **Personalized Summary** (`summary`).
  - **Interactive Preparation Checklist** (`checklist` with priority badges & local check-off state).
  - **Backward Milestone Timeline** (`timeline`: Today → Pre-deadline → Deadline Day).
  - **Pro Tips** (`tips`).

### 3.5 Empty, Loading & Error States
- **Empty initial state:** Clear 3-step explanation (*1. Pick a profile → 2. TinyFish scans live web → 3. Get ranked opportunities & action plans*).
- **Error state:** Friendly retry banner if backend is unreachable or all sources time out.

---

## 4. Person B — 90-Minute Execution Checklist
- **0–10 min:** Lock JSON contract with Person A; scaffold React/Next + Tailwind app.
- **10–30 min:** Build Profile panel, 1-click Demo Presets, Custom URL input, and API client service.
- **30–55 min:** Build Live Agent Activity bar, Ranked Opportunity Cards, and Filter/Sort controls.
- **55–65 min:** Build Action Plan Drawer/Modal (`POST /api/plan` integration + interactive checklist).
- **65–90 min:** Wire to Person A's live backend, verify zero mock data remains, polish projector readability, and finalize the 2-minute live demo flow.
