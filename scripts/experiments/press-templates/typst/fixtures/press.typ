#let data = json("content.json")
#set page(width: 612pt, height: 792pt, margin: 36pt, footer: context {
  let observations = query(<probe-fit>)
  if observations.len() > 0 {
    text(size: 5pt, fill: rgb("#66727a"))[#observations.first().value.marker]
  }
})
#set text(font: data.font, size: 11pt, fallback: false)

#let content-width = 540pt
#let article-width = 360pt
#let layout = [
  #text(size: 24pt, weight: "bold")[#data.name]
  #v(4pt)
  #text(size: 12pt, weight: "bold")[#data.deck]
  #v(12pt)
  #image(data.image, width: content-width, height: 160pt, fit: "cover")
  #v(12pt)
  #block(width: article-width)[#text[#data.body]]
]

#context {
  let measured = measure(layout, width: content-width)
  let fits = measured.height <= 720pt
  let fit-label = if fits { "true" } else { "false" }
  let marker = "SNC_PROBE_FIT width=" + str(measured.width.pt()) + " height=" + str(measured.height.pt()) + " limit=720 fits=" + fit-label
  [
    #metadata((
      engine: str(sys.version),
      width: measured.width.pt(),
      height: measured.height.pt(),
      limit: 720,
      fits: fit-label,
      marker: marker,
    )) <probe-fit>
    #if sys.inputs.at("strict", default: "false") == "true" and not fits {
      panic("press fixture does not fit within the 720pt content region")
    }
    #layout
  ]
}
