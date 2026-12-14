import { z } from 'zod'
import { createHash } from 'node:crypto'

function normalizeMobile(value) {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 10) return '+1' + digits
  return '+' + digits
}

const name = z.string().trim().min(1).max(100)
const mobile = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ().-]+$/, 'Use digits and standard phone formatting')
  .transform(normalizeMobile)
  .pipe(z.string().regex(/^\+120255501\d{2}$/, 'Use a fictional +1 202 555 01xx number'))

const contact = z.object({ name, mobile })
export const webhook = z.object({
  leads: z
    .array(contact.extend({ source: name, optedOut: z.boolean() }))
    .min(1)
    .max(500),
  start: z.literal(false).optional(),
})
export const campaign = z.strictObject({
  phone_number: z.literal('+12025550100'),
  leads: z.array(contact.strict()).min(1).max(500),
  start: z.literal(false),
})

function chooseLead(current, incoming) {
  if (!current) return incoming

  if (current.optedOut !== incoming.optedOut) {
    return incoming.optedOut ? incoming : current
  }

  return incoming.name < current.name ? incoming : current
}

export function processLeads(leads) {
  const selectedByMobile = new Map()
  for (const lead of leads) {
    const current = selectedByMobile.get(lead.mobile)
    selectedByMobile.set(lead.mobile, chooseLead(current, lead))
  }

  // Keep every row for review, but only send eligible contacts to the mock.
  const rows = []
  const eligible = []
  for (const lead of leads) {
    let reason = null
    if (selectedByMobile.get(lead.mobile) !== lead) {
      reason = 'Duplicate'
    } else if (lead.optedOut) {
      reason = 'Opted out'
    } else {
      eligible.push({ mobile: lead.mobile, name: lead.name })
    }
    rows.push({ ...lead, reason })
  }
  eligible.sort((first, second) => first.mobile.localeCompare(second.mobile))
  const payload = { phone_number: '+12025550100', leads: eligible, start: false }
  const hash = createHash('sha256').update(JSON.stringify(payload)).digest('hex')

  const uniqueNumbers = selectedByMobile.size
  const counts = {
    total: leads.length,
    eligible: eligible.length,
    duplicates: leads.length - uniqueNumbers,
    optedOut: uniqueNumbers - eligible.length,
  }
  return { rows, payload, hash, counts }
}
