const sample = [
  ['Aarav Mehta', '01', 'Contact form'],
  ['Maya Chen', '02', 'Product demo'],
  ['Noah Wilson', '03', 'Newsletter', true],
  ['Olivia Davis', '04', 'Contact form'],
  ['Aarav Mehta', '01', 'Newsletter', false, '(202) 555-01'],
  ['Priya Shah', '05', 'Product demo'],
  ['Ethan Brooks', '06', 'Contact form'],
  ['Maya Chen', '02', 'Newsletter', true],
  ['Zoe Patel', '07', 'Newsletter'],
  ['Liam Carter', '08', 'Product demo'],
]

export function fixture(failure = false) {
  const leads = []
  for (const [name, suffix, source, optedOut = false, prefix = '+120255501'] of sample) {
    const lastTwoDigits = failure ? Number(suffix) + 20 : suffix
    leads.push({ name, source, optedOut, mobile: prefix + lastTwoDigits })
  }
  return { leads }
}
