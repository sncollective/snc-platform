// Trusted platform wrapper. The worker substitutes only the marked literals
// after validating the admitted source path and page request.
#import "__SNC_ENTRYPOINT_PATH__" as template

#set page(
  width: __SNC_PAGE_WIDTH_PT__pt,
  height: __SNC_PAGE_HEIGHT_PT__pt,
  margin: __SNC_INSET_PT__pt,
  header: none,
  footer: none,
)
#set text(fallback: false)

#let data = json(sys.inputs.at("data-path"))
#let body = template.render(data.bindings)
#if type(body) != content {
  panic("template render did not return content")
}

#context {
  layout(size => {
    let measured = measure(body, width: size.width)
    [
      #metadata((
        jobId: sys.inputs.at("job-id"),
        variantId: sys.inputs.at("variant-id"),
        engine: str(sys.version),
        availableWidthPt: size.width.pt(),
        availableHeightPt: size.height.pt(),
        insetPt: __SNC_INSET_PT__,
        contentWidthPt: measured.width.pt(),
        contentHeightPt: measured.height.pt(),
      )) <snc-runtime-layout>
      #block(width: size.width, breakable: false)[#body]
    ]
  })
}
