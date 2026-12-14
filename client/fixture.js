const sample = [
  ['Aarav Mehta', '01', 'Contact form'],
  ['Maya Chen', '02', 'Product demo'],
  ['Noah Wilson', '03', 'Newsletter', true],
  ['Olivia Davis', '04', 'Contact form'],
  ['Aarav Mehta', '01', 'Newsletter'],
  ['Priya Shah', '05', 'Product demo'],
  ['Ethan Brooks', '06', 'Contact form'],
  ['Maya Chen', '02', 'Newsletter', true],
  ['Zoe Patel', '07', 'Newsletter'],
  ['Liam Carter', '08', 'Product demo'],
]
export function fixture(failure = false) {
  return {
    leads: sample.map(([name, suffix, source, optedOut = false], i) => ({
      name,
      source,
      optedOut,
      mobile: (i === 4 ? '(202) 555-01' : '+120255501') + (failure ? Number(suffix) + 20 : suffix),
    })),
  }
}
