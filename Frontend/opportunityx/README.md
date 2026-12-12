# OpportunityX frontend

## Run
    npm install
    cp .env.example .env    # set VITE_API_BASE_URL if the backend is elsewhere
    npm run dev             # http://localhost:5173

The backend must allow CORS from http://localhost:5173.
There is no mock data in the app: without a backend you get the retry banner.

## Contract this assumes (check against PRD_BACKEND.md; edit src/api.js if different)

POST /api/discover
    request  { skills[], interests[], categories[],
               preferences: { remote_only, location, paid_only }, custom_urls[] }
    response { opportunities: [{ id, title, organizer, category, deadline, match_score (0-100),
               match_reason, eligibility, reward, application_url, source_url }],
               sources_checked: [{ url, status: "success"|"failed", count }], duration_ms }

POST /api/plan
    request  { profile: <discover request>, opportunity: <one opportunity> }
    response { summary, checklist: [{ task, priority }],
               timeline: [{ date, label, description }], tips: [string] }

## Tracker and notifications
- Tracker lives at `#/tracker` (tab or separate window): Pending, Working, Completed. Drag cards or use the arrows.
- Ticking a checklist item moves a Pending opportunity to Working.
- Notifications: scan finished or failed, status changes, checklist complete, deadlines 7, 3 and 1 days out.
- Alerts only fire while the app is open. Tracker and notifications are stored in this browser only.
