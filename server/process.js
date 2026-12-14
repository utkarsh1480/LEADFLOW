import { z } from 'zod'
import { createHash } from 'node:crypto'

const name = z.string().trim().min(1).max(100)
const mobile = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ().-]+$/, 'Use digits and standard phone formatting')
  .transform((value) => {
    const digits = value.replace(/\D/g, '')
    return '+' + (digits.length === 10 ? '1' : '') + digits
  })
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

export function processLeads(leads) {
  // Select one representative per number. An opt-out always wins.
  const winners = new Map()
  for (const lead of leads) {
    const previous = winners.get(lead.mobile)
    if (
      !previous ||
      (lead.optedOut && !previous.optedOut) ||
      (lead.optedOut === previous.optedOut && lead.name < previous.name)
    ) {
      winners.set(lead.mobile, lead)
    }
  }
  const rows = leads.map((lead) => ({
    ...lead,
    reason: winners.get(lead.mobile) !== lead ? 'Duplicate' : lead.optedOut ? 'Opted out' : null,
  }))
  const eligible = rows
    .filter((row) => !row.reason)
    .map(({ mobile, name }) => ({ mobile, name }))
    .sort((a, b) => a.mobile.localeCompare(b.mobile))
  const payload = { phone_number: '+12025550100', leads: eligible, start: false }
  return {
    rows,
    payload,
    hash: createHash('sha256').update(JSON.stringify(payload)).digest('hex'),
    counts: {
      total: leads.length,
      eligible: eligible.length,
      duplicates: leads.length - winners.size,
      optedOut: winners.size - eligible.length,
    },
  }
}
