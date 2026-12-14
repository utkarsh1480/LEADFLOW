import cors from 'cors'
import express from 'express'
import { openDatabase, listCampaigns, getCampaign, saveCampaign } from './database.js'
import { campaign, processLeads, webhook } from './process.js'

function sendValidationError(res, issues) {
  const onlyLeadErrors = issues.every((issue) => issue.path[0] === 'leads')
  const status = onlyLeadErrors ? 400 : 422
  const error = onlyLeadErrors
    ? 'Invalid leads'
    : 'Invalid payload. Campaigns require start: false.'
  const details = issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }))
  return res.status(status).json({ error, issues: details })
}

function mockCampaignResponse(savedCampaign, phoneNumber) {
  const { id, campaign_number, eligible } = savedCampaign
  return {
    success: true,
    data: {
      campaign: {
        id,
        campaign_number,
        status: 'pending',
        is_active: true,
        started: false,
        started_at: null,
        phone_number: phoneNumber,
        leads_submitted: eligible,
        leads_queued_for_calls: eligible,
      },
      ignored_columns: [],
      message: 'Campaign created and awaiting approval.',
    },
  }
}

// Webhook and mock API requests use the same validation and storage rules.
function handleSubmission(req, res, db, demo) {
  const isMockApi = req.path === '/v1/campaigns'
  const schema = isMockApi ? campaign : webhook
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) {
    return sendValidationError(res, parsed.error.issues)
  }

  let leads = parsed.data.leads
  if (isMockApi) {
    // Direct API requests already contain filtered contacts.
    leads = leads.map((lead) => ({ ...lead, source: 'Mock API', optedOut: false }))
  }

  const batch = processLeads(leads)
  if (batch.counts.eligible === 0) {
    return res.status(400).json({ error: 'No eligible leads', ...batch.counts })
  }
  if (!campaign.safeParse(batch.payload).success) {
    return res.status(400).json({ error: 'Invalid leads' })
  }

  const scenario = demo && req.get('X-Demo')
  if (scenario === 'fail') {
    return res.status(503).json({ error: 'Mock service unavailable. No campaign was saved.' })
  }

  // A demo retry can succeed while the original queue still has a pending campaign.
  const scope = scenario === 'retry' ? 'retry' : 'main'
  const saved = saveCampaign(db, batch, scope)
  if (saved.result === 'conflict') {
    return res.status(409).json({ error: 'A different campaign is pending approval.' })
  }

  const status = saved.result === 'created' ? 201 : 200
  if (isMockApi) {
    return res.status(status).json(mockCampaignResponse(saved.campaign, batch.payload.phone_number))
  }
  return res.status(status).json(saved)
}

export function createApp(path = ':memory:', demo = false, clientOrigin) {
  const app = express()
  const db = openDatabase(path)
  app.locals.db = db

  if (clientOrigin) {
    app.use(cors({ origin: [clientOrigin], methods: ['GET', 'POST'] }))
  }
  app.use(express.json())
  app.get('/api/health', (req, res) => {
    db.prepare('SELECT 1 FROM campaigns LIMIT 1').get()
    res.json({ ok: true, demo })
  })

  app.get('/api/campaigns', (req, res) => {
    res.json(listCampaigns(db))
  })

  app.get('/api/campaigns/:id', (req, res) => {
    const details = getCampaign(db, req.params.id)
    if (!details) return res.status(404).json({ error: 'Campaign not found' })
    res.json(details)
  })

  if (demo) {
    app.post('/api/demo/reset', (req, res) => {
      if (!req.is('application/json')) return res.sendStatus(415)
      db.exec('DELETE FROM campaigns')
      res.json({ reset: true })
    })
  }

  app.post(['/api/webhook/leads', '/v1/campaigns'], (req, res) => {
    handleSubmission(req, res, db, demo)
  })

  app.use((error, req, res, next) => {
    if (error.status === 400) return res.status(400).json({ error: 'Malformed JSON' })
    console.error(error)
    res.status(500).json({ error: 'Could not process request' })
  })
  return app
}
