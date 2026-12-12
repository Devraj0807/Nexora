# OpportunityX Backend

FastAPI backend for **OpportunityX**, powered by live **TinyFish** web-agent extraction.

## Setup & Run

```powershell
cd opportunityx/backend
uv venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# Add your TINYFISH_API_KEY to .env
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8000 --reload
```

## Endpoints
- `GET /api/health` — Checks server readiness & TinyFish API key configuration.
- `POST /api/discover` — Runs live concurrent TinyFish extractions across target URLs and ranks opportunities against the user profile.
- `POST /api/plan` — Generates a personalized checklist, timeline, and tips for a selected opportunity.
- Interactive Swagger docs: `http://localhost:8000/docs`
