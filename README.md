# LeadFlow

A local review queue for synthetic website leads. A mock n8n delivery creates a pending campaign that you can inspect and replay. There are no credentials, external integrations, dialer, or campaign start action.

## Run locally

Use Node.js 24 (tested on 24.11.0) and npm. Run these from the project root.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:5173. Concurrently starts Vite and Express on loopback. Vite proxies both API prefixes to port 3001. Stop both with Ctrl+C. Node may print an experimental SQLite warning. Restart the dev command after changing server code.

- `npm test` runs the Node test suite with isolated databases.
- `npm run build` generates the production frontend in `client/dist`. Axios uses VITE_API_URL when set and same-origin routes otherwise.

## Optional hosted demo

Use the repository root on both platforms. Leave Root Directory blank. Use Node 24 and replace the example domains with your actual HTTPS origins.

1. Create a Render Node web service. Set Build Command to `npm ci`, Start Command to `npm start`, and Health Check Path to `/api/health`. Render supplies PORT. Set `NODE_ENV=production`.
2. For durable SQLite, attach a [Render persistent disk](https://render.com/docs/disks) at `/var/data` and set `SQLITE_PATH=/var/data/leadflow.sqlite`. The mount must exist before startup. Without a disk, omit SQLITE_PATH and expect data loss on redeploy or restart.
3. In Vercel, set `VITE_API_URL=https://your-service.onrender.com` before building. Leave off the /api suffix. The root vercel.json sets `npm run build` and `client/dist`. Redeploy after changing the variable.
4. Set Render's `CLIENT_URL=https://your-project.vercel.app` to the exact production browser origin and restart the service. Preview domains need their own matching configuration. Check the backend's `/api/health` for `{"ok":true,"demo":false}`.
5. Use **Simulate Webhook**, **View Details** and **Replay Same Webhook**. Reset and failure simulation are development-only. All visitors share the same pending campaign. Keep access limited to reviewers.

Local development needs no environment file. If you change backend code, restart the local server before refreshing the frontend.

## Architecture

```mermaid
flowchart LR
  UI[React + Vite] -->|Synthetic JSON| Hook[Express webhook]
  Hook --> Filter[Zod validation and consent filtering]
  Filter --> Mock[Local campaign service]
  Direct[POST /v1/campaigns] --> Mock
  Mock -->|SHA-256 and transaction| DB[(SQLite)]
  UI -->|List and details| Read[Express GET routes]
  Read --> DB
```

JavaScript throughout. React uses Tailwind CSS and Lucide icons. The Express routes share an in-process mock so campaign creation and storage happen in one transaction. Node provides crypto and SQLite. The [n8n webhook](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/) and [Vomyra campaign](https://docs.vomyra.com/docs/api-reference/campaigns/create) docs are contract references only.

## Walkthrough

1. Choose **Reset Demo** to clear local synthetic campaigns. **Simulate Webhook** sends the ten records in `client/fixture.js`. Expect six eligible, two duplicates and two opted out.
2. Open **View Details** to inspect all ten rows. Maya's opt-out overrides the earlier submission.
3. Choose **Replay Same Webhook**. The original ID returns and the row count stays at one.
4. Choose **Simulate API Failure**. A second fixture with different numbers returns 503 without saving anything. **Retry** submits that fixture to an isolated demo queue so the original pending campaign remains intact. The dashboard totals include both queues. Repeating a successful retry reuses its ID.
5. **Reset Demo** clears both queues. Otherwise data persists in `server/leadflow.sqlite`.

[Success](screenshots/success.png) · [Failure](screenshots/failure.png) · [Details](screenshots/details.png) · [Mobile](screenshots/mobile.png)

## Local API examples

Start with an empty queue. The two POST examples below produce the same eligible payload, so the second returns the saved ID. Use either first to see a 201 response.

```sh
base=http://127.0.0.1:3001
curl -i "$base/api/webhook/leads" -H 'Content-Type: application/json' \
  -d '{"leads":[{"name":"Aarav Mehta","mobile":"(202) 555-0101","source":"Contact form","optedOut":false}]}'

curl -i "$base/v1/campaigns" -H 'Content-Type: application/json' \
  -d '{"phone_number":"+12025550100","leads":[{"mobile":"+12025550101","name":"Aarav Mehta"}],"start":false}'

curl "$base/api/campaigns"
curl "$base/api/campaigns/REPLACE_WITH_ID"
```

The webhook returns `result` (created or reused) and `campaign`. The direct mock accepts prefiltered contacts and returns `data.campaign`. Invalid leads or zero eligible contacts return 400. A different pending payload returns 409. Invalid request structure or a start attempt returns 422.

Outside production, send `X-Demo: fail` to force 503 or `X-Demo: retry` for the separate retry queue. POST an empty JSON object to `/api/demo/reset` to erase demo data. Setting `NODE_ENV=production` disables these server controls.

## Idempotency and assumptions

- Only fictional +1 202 555 01xx numbers are accepted. Ten-digit US numbers get a +1 prefix. Batches contain 1–500 records.
- One row represents each normalized mobile. An opt-out wins, with the lexicographically first trimmed name breaking consent ties. Remaining rows count as duplicates. The three categories sum to the input size.
- Eligible mobile/name pairs are sorted by mobile. SHA-256 covers the resulting JSON, fixed caller number and forced false start flag. Source, excluded rows and input order do not affect the key. A replay retains the first saved review details.
- SQLite takes a write lock before lookup with BEGIN IMMEDIATE. A unique hash protects against duplicate insertion, and a partial unique index permits one pending campaign per queue. A new payload needs a reset because this demo has no approval workflow.
- There is no authentication. Use synthetic data only. Hosted visitors share one queue, and CORS does not block direct API clients.
