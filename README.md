# FormForge

React + Vite + Tailwind frontend (`/frontend`) and Express + MongoDB backend (`/backend`), implemented in JavaScript and JSX.

## Run it
1. MongoDB running locally (or an Atlas URI).
2. Copy `backend/.env.example` to `backend/.env`. Set `MONGODB_URI`, `CLERK_PUBLISHABLE_KEY`, and `CLERK_SECRET_KEY` using your MongoDB and Clerk configuration; the example file itself is not loaded by the server.
3. Copy `frontend/.env.example` to `frontend/.env` and set `VITE_CLERK_PUBLISHABLE_KEY` to the publishable key for the same Clerk instance. Never put `CLERK_SECRET_KEY`, MongoDB credentials, or Google OAuth secrets in frontend variables; variables prefixed with `VITE_` are included in the browser build.
4. Run `npm install` in both `backend` and `frontend`.
5. In separate terminals, start the API with `npm run dev` and the background worker with `npm run dev:worker` from `backend`, then start the frontend with `npm run dev` from `frontend` (ports 4000 and 5173, respectively). In development, the frontend proxies `/api` to `http://localhost:4000` by default; override `VITE_API_PROXY_TARGET` if needed.

The API starts listening even when its configuration or MongoDB is unavailable. `http://localhost:4000/api/health/live` (also available at the legacy `/api/health`) reports whether the process is serving requests. `http://localhost:4000/api/health/ready` reports readiness and returns `503` until required configuration is present and MongoDB is reachable. Signup and login require the API to be ready. The backend reads only `backend/.env` (or its deployment environment).

When deploying frontend and backend separately, set the frontend build variable `VITE_API_BASE_URL` to the backend origin (for example `https://api.example.com`) or its `/api` URL. This is a public URL and is embedded in the frontend build; do not put credentials in it. Set the backend `CLIENT_ORIGIN` to the frontend origin so browser requests are allowed by CORS. Rebuild the frontend after changing `VITE_API_BASE_URL`. Set backend `PORT` to the platform-provided port when required by the host.

The root and frontend Vercel configurations provide SPA fallback for frontend routes while excluding `/api`; production API requests must use the configured backend URL.

## Tests
Run the focused validation/component suite with `npm test` from `backend`. Run the Mongo-backed workflow end-to-end suite with `npm run test:e2e` from `backend`; it requires the configured MongoDB and Clerk environment and creates then removes temporary test records and uploads.

## Response management
The form Responses page uses the authenticated `GET /api/forms/:id/responses` endpoint with server-side pagination, search, date/question/answer/status filters, and sorting. Responses are paginated by default. Analytics use `GET /api/forms/:id/analytics` and MongoDB aggregation pipelines rather than loading response documents into the frontend. CSV and Excel-compatible SpreadsheetML (`.xls`) exports use the same filters. Response status updates use `PATCH /api/forms/:id/responses/:responseId/status`; bulk deletion uses `DELETE /api/forms/:id/responses` with up to 500 response IDs. Requests are restricted to forms owned by the authenticated user.

## Authentication and account migration
Sign-in, sign-up, and password recovery are handled by Clerk. The frontend uses `VITE_CLERK_PUBLISHABLE_KEY`; the backend requires `CLERK_SECRET_KEY` and the same publishable key as `CLERK_PUBLISHABLE_KEY`. Never put `CLERK_SECRET_KEY` in a frontend environment file. Configure these through Clerk for each deployment environment. Existing FormForge accounts are linked to Clerk only after a user signs in with a verified primary email that matches the saved account. Existing passwords are not imported, so users must create or recover their password through Clerk.

## Uploads
Set `UPLOAD_DIR` in the backend environment to a private, persistent directory (the default is `uploads`, relative to the backend process working directory). The worker removes uploads that remain unsubmitted after 24 hours; it also checks response references before deleting any file. `MAX_UPLOAD_SIZE_BYTES` configures the global upload cap (default 10 MiB); a file field's optional maximum size applies as a stricter per-field cap. The public form supplies this configured limit to the browser, and the backend rejects files over either limit before storage. PNG, JPEG, and PDF files are stored outside the public web root and downloadable only by the form owner. Back up this directory along with the MongoDB database.

## Background worker deployment

Deploy the backend API and worker as separate processes. The API command is `npm start`; the worker command is `npm run worker` from `backend`. The worker runs Google Sheets delivery and abandoned-upload cleanup, handles `SIGINT`/`SIGTERM` gracefully, and retries deliveries with bounded backoff. Without a running worker, queued Sheets deliveries and upload cleanup will not progress.

The worker and API must use the same MongoDB database and the same persistent `UPLOAD_DIR` contents. For separate hosts or containers, mount a shared persistent volume at the same path. Configure the worker with `MONGODB_URI` and, when Google Sheets is enabled, the backend Google OAuth credentials and token encryption key. Multiple worker replicas may run: delivery claims and upload cleanup use atomic MongoDB state transitions so jobs are not normally processed concurrently. Sheets delivery also writes a stable submission ID column and checks it before appending, making retries safe after an ambiguous Google API response. Keep MongoDB indexes enabled or provision the schema indexes during deployment.

## What each phase added
| Phase | Where |
|---|---|
| 1-2 Design system, layout, routing, dashboard | `src/components/ui.jsx`, `AppLayout.jsx`, `src/pages/Dashboard.jsx` |
| 3 Templates and form editor | `src/pages/CreateForm.jsx`, `Editor.jsx`, `EditorPanels.jsx`, `src/services/templates.js`, `fieldTypes.js` |
| Backend and API connection, auth | `server/`, `src/services/api.js`, `src/store/index.js`, `src/pages/Auth.jsx` |
| 4 Preview, share, public form | `Preview.jsx`, `Share.jsx`, `PublicForm.jsx`, `src/components/FormRenderer.jsx` |
| 5 Responses and analytics | `Responses.jsx`, `Analytics.jsx`, `src/services/responses.js` |
| 6 Landing page and settings | `Landing.jsx`, `Settings.jsx`, `src/services/theme.js`, `server/src/routes/settings.js` |
