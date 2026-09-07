// Approved alternate-binding test-only fixture.
// The banner media object is intentionally inspected as JSON only; it is not resolved.
#import "press-primitives.typ": snc_print_baseline, snc_print_space_2

#let render(data) = [
  #set text(font: "Liberation Sans", fallback: false)
  #text(size: 18pt)[Enabled: #if data.enabled { "true" } else { "false" }]
  #v(snc_print_space_2)
  #text[Members: #str(data.members.len())]
  #v(snc_print_baseline)
  #text[Location: #if data.location == none { "none" } else { data.location }]
  #v(snc_print_baseline)
  #text[Banner: #if data.banner == none { "none" } else { "present" }]
]
