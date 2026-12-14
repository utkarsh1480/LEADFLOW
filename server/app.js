import cors from 'cors'
import express from 'express'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { campaign, processLeads, webhook } from './process.js'

export function createApp(path = ':memory:', demo = false, clientOrigin) {
  const app = express()
  const db = new DatabaseSync(path)
  app.locals.db = db
  db.exec(`PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY, campaign_number TEXT UNIQUE, input_hash TEXT UNIQUE,
      scope TEXT, total INTEGER, eligible INTEGER, duplicates INTEGER, optedOut INTEGER,
      status TEXT, started INTEGER CHECK(started = 0), created TEXT, rows TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active ON campaigns(scope) WHERE status='pending';`)
  const fields =
    'id,campaign_number,total,eligible,duplicates,optedOut,status,started,created,scope'
  const summary = (row) => ({ ...row, started: false })
  if (clientOrigin) {
    app.use(cors({ origin: [clientOrigin], methods: ['GET', 'POST'] }))
  }
  app.use(express.json())
  app.get('/api/health', (req, res) => {
    db.prepare('SELECT 1 FROM campaigns LIMIT 1').get()
    res.json({ ok: true, demo })
  })
  app.get('/api/campaigns', (req, res) => {
    res.json(
      db
        .prepare('SELECT ' + fields + ' FROM campaigns ORDER BY rowid DESC')
        .all()
        .map(summary),
    )
  })
  app.get('/api/campaigns/:id', (req, res) => {
    const row = db
      .prepare('SELECT ' + fields + ',rows FROM campaigns WHERE id=?')
      .get(req.params.id)
    if (!row) return res.status(404).json({ error: 'Campaign not found' })
    res.json({ ...summary(row), rows: JSON.parse(row.rows) })
  })
  if (demo)
    app.post('/api/demo/reset', (req, res) => {
      if (!req.is('application/json')) return res.sendStatus(415)
      db.exec('DELETE FROM campaigns')
      res.json({ reset: true })
    })

  // Both routes share one in-process mock. No network call or external side effect.
  function submit(batch, scenario) {
    const { payload, counts, rows, hash } = batch
    const parsed = campaign.safeParse(payload)
    if (!parsed.success) return [400, { error: 'Invalid leads' }]
    if (scenario === 'fail')
      return [503, { error: 'Mock service unavailable. No campaign was saved.' }]
    const scope = scenario === 'retry' ? 'retry' : 'main'
    db.exec('BEGIN IMMEDIATE')
    try {
      const existing = db
        .prepare('SELECT ' + fields + ' FROM campaigns WHERE input_hash=?')
        .get(hash)
      if (existing) return [200, { result: 'reused', campaign: summary(existing) }]
      if (db.prepare("SELECT 1 FROM campaigns WHERE scope=? AND status='pending'").get(scope)) {
        return [
          409,
          { error: 'A different campaign is pending approval.' },
        ]
      }
      const id = 'cmp_' + randomUUID().replaceAll('-', '').slice(0, 12)
      const number = 'LF-' + randomUUID().slice(0, 8).toUpperCase()
      const created = new Date().toISOString()
      db.prepare("INSERT INTO campaigns VALUES (?,?,?,?,?,?,?,?,'pending',0,?,?)").run(
        id,
        number,
        hash,
        scope,
        counts.total,
        counts.eligible,
        counts.duplicates,
        counts.optedOut,
        created,
        JSON.stringify(rows),
      )
      return [
        201,
        {
          result: 'created',
          campaign: {
            id,
            campaign_number: number,
            ...counts,
            status: 'pending',
            started: false,
            created,
            scope,
          },
        },
      ]
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    } finally {
      if (db.isTransaction) db.exec('COMMIT')
    }
  }

  app.post(['/api/webhook/leads', '/v1/campaigns'], (req, res) => {
    const direct = req.path === '/v1/campaigns'
    const parsed = (direct ? campaign : webhook).safeParse(req.body)
    if (!parsed.success) {
      const issues = parsed.error.issues
      const badLeads = issues.every((issue) => issue.path[0] === 'leads')
      return res.status(badLeads ? 400 : 422).json({
        error: badLeads ? 'Invalid leads' : 'Invalid payload. Campaigns require start: false.',
        issues: issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      })
    }
    const batch = processLeads(
      direct
        ? parsed.data.leads.map((lead) => ({ ...lead, source: 'Mock API', optedOut: false }))
        : parsed.data.leads,
    )
    if (!batch.counts.eligible)
      return res.status(400).json({ error: 'No eligible leads', ...batch.counts })
    const scenario = demo && req.get('X-Demo')
    const [code, body] = submit(batch, scenario)
    if (!direct || code >= 400) return res.status(code).json(body)
    const { id, campaign_number, eligible } = body.campaign
    res.status(code).json({
      success: true,
      data: {
        campaign: {
          id,
          campaign_number,
          status: 'pending',
          is_active: true,
          started: false,
          started_at: null,
          phone_number: batch.payload.phone_number,
          leads_submitted: eligible,
          leads_queued_for_calls: eligible,
        },
        ignored_columns: [],
        message: 'Campaign created and awaiting approval.',
      },
    })
  })
  app.use((error, req, res, next) => {
    if (error.status === 400) return res.status(400).json({ error: 'Malformed JSON' })
    console.error(error)
    res.status(500).json({ error: 'Could not process request' })
  })
  return app
}
