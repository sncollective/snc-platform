// Approved test-only fixture. The adapter invokes this module's render(data).
#import "press-primitives.typ": snc_print_baseline, snc_print_space_2

#let render(data) = [
  #set text(font: "Liberation Sans", fallback: false)
  #text(size: 24pt, weight: "bold")[#data.title]
  #v(snc_print_space_2)
  #par(leading: snc_print_baseline)[#data.body]
  #v(snc_print_space_2)
  #image("/package/images/fixture.png", width: 8pt, height: 8pt)
]
