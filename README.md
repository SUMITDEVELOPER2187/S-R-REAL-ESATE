# S&D Real Estate – Smart Property Listing & Recommendation

Full‑stack React + Express app for curated property discovery, portfolio simulation, and admin operations.

## Runbook
- `npm run dev` — Vite dev server (port 3000).
- `npm run server` — Express + MongoDB API (port 4000, proxied at `/api` in dev).
- `npm run dev:full` — run client and server together (3000 + 4000).
- `npm run build` — production build of the client.
- `npm run lint` — lint JavaScript/JSX.

### Environment
Copy `.env.example` to `.env` and fill API, MongoDB, and email credentials. Frontend uses `VITE_API_URL` (falls back to `/api`).

## Project Structure
```
.
├─ index.html                 # points to /src/app/main.jsx
├─ vite.config.js             # alias @ -> /src
├─ public/                    # static assets (served as-is)
├─ src/
│  ├─ app/                    # application shell & routing
│  │  ├─ App.jsx / App.css
│  │  ├─ index.css
│  │  └─ routes/AppRoutes.jsx
│  ├─ components/             # reusable UI atoms
│  │  ├─ chat/RealEstateChatbot.jsx
│  │  └─ stats/StatCard.jsx
│  ├─ config/                 # static data & defaults
│  │  ├─ filters.js
│  │  └─ locations.js
│  ├─ features/               # feature-sliced pages & hooks
│  │  ├─ auth/ (hooks, AuthPage.jsx)
│  │  ├─ admin/ (hooks, DashboardPage.jsx)
│  │  ├─ properties/ (hooks, Listings & Detail pages)
│  │  └─ marketing/ (Home, About, Pricing, Contact, Report)
│  ├─ lib/                    # shared client utilities
│  │  ├─ api.js
│  │  ├─ imageUpload.js
│  │  ├─ pricing.js
│  │  ├─ property.js
│  │  ├─ roomSetup.js
│  │  └─ validation.js
│  └─ assets/
└─ server/                    # Express API (config, db, routes, data)
```

## Notes
- Import alias: use `@/…` for anything under `src`.
- Keep new client modules feature-scoped (place hooks/pages next to each other under `src/features/*`).
- Server remains under `server/`; consider adding controllers/services split as next refactor step.
