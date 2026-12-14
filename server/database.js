import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'

export function openDatabase(path) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY, campaign_number TEXT UNIQUE, input_hash TEXT UNIQUE,
      scope TEXT, total INTEGER, eligible INTEGER, duplicates INTEGER, optedOut INTEGER,
      status TEXT, started INTEGER CHECK(started = 0), created TEXT, rows TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS active ON campaigns(scope) WHERE status='pending';`)
  return db
}

const summaryFields =
  'id,campaign_number,total,eligible,duplicates,optedOut,status,started,created,scope'

function campaignSummary(row) {

  return { ...row, started: false }
}

export function listCampaigns(db) {
  const query = db.prepare(`SELECT ${summaryFields} FROM campaigns ORDER BY rowid DESC`)
  return query.all().map(campaignSummary)
}

export function getCampaign(db, id) {
  const query = db.prepare(`SELECT ${summaryFields}, rows FROM campaigns WHERE id = ?`)
  const row = query.get(id)
  if (!row) return null
  return { ...campaignSummary(row), rows: JSON.parse(row.rows) }
}

function insertCampaign(db, batch, scope) {
  const { counts, rows, hash } = batch
  const id = 'cmp_' + randomUUID().replaceAll('-', '').slice(0, 12)
  const number = 'LF-' + randomUUID().slice(0, 8).toUpperCase()
  const created = new Date().toISOString()

  const insert = db.prepare(`
    INSERT INTO campaigns (
      id, campaign_number, input_hash, scope, total, eligible, duplicates,
      optedOut, status, started, created, rows
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)
  `)
  insert.run(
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

  return {
    id,
    campaign_number: number,
    ...counts,
    status: 'pending',
    started: false,
    created,
    scope,
  }
}

function findOrCreateCampaign(db, batch, scope) {
  // Check for a replay first. A matching campaign is allowed even while pending.
  const byHash = db.prepare(`SELECT ${summaryFields} FROM campaigns WHERE input_hash = ?`)
  const existing = byHash.get(batch.hash)
  if (existing) {
    return { result: 'reused', campaign: campaignSummary(existing) }
  }

  const pending = db.prepare("SELECT 1 FROM campaigns WHERE scope = ? AND status = 'pending'")
  if (pending.get(scope)) {
    return { result: 'conflict' }
  }

  return { result: 'created', campaign: insertCampaign(db, batch, scope) }
}

export function saveCampaign(db, batch, scope) {

  db.exec('BEGIN IMMEDIATE')
  try {
    const result = findOrCreateCampaign(db, batch, scope)
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}
