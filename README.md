# LeadFlow

LeadFlow receives sample website leads through a mock webhook, removes duplicates, and excludes anyone who opted out. It saves eligible leads in SQLite as a campaign awaiting review. No real calls are made.

## Run locally

Install Node.js 24 or later and npm. From the project root, run

```bash
npm install
npm run dev
```

Once the React frontend and Express backend start, open [LeadFlow](http://127.0.0.1:5173). No API keys or `.env` file are needed. Press `Ctrl+C` to stop both servers.

## Try the demo

1. Click Simulate Webhook to send 10 sample leads for review.\
   LeadFlow excludes two duplicates and two opt-outs, leaving six eligible leads.

2. Click View Details to see each lead’s name, phone number, and source.\
   Check the Exclusion reason column to see why a lead was left out.

3. Note the campaign ID, then click Replay Same Webhook to resend the same leads.\
   Check that the ID stays the same and no new campaign appears in the queue.

Locally, you can also use **Simulate API Failure** to test Retry, or Reset Demo to clear the queue.

## Other commands

- `npm test` runs the backend tests.
- `npm run build` builds the frontend in `client/dist`.
- `npm start` runs the backend only.
