---
kind: source
fetched: 2026-12-16T17:14:00Z
version: "Chrome Lighthouse DOM-size audit & scikit-image Douglas-Peucker source fetched 2026-12-16"
source_url: https://developer.chrome.com/docs/lighthouse/performance/dom-size
status: active
---

# Browser Page DOM-Size Audit Thresholds and Polygon Simplification for SVG Exports

Direct raw-file verification fetched via HTTP on 2026-12-16 UTC from Chrome for Developers (Lighthouse documentation) and `scikit-image`.

<span id="s1"></span>
> How the Lighthouse DOM size audit fails
> Lighthouse reports the total DOM elements for a page, the page's maximum DOM depth, and its maximum child elements:
> Lighthouse flags pages with DOM trees that:
> Warns when the body element has more than ~800 nodes.
> Errors when the body element has more than ~1,400 nodes.

Scope: Verbatim from `https://developer.chrome.com/docs/lighthouse/performance/dom-size` (HTTP 200, dateModified 2024-06-21). Establishes Chrome Lighthouse's page-level performance-audit thresholds (`~800` warning, `~1,400` error) for total `<body>` DOM nodes. This is a page performance-audit threshold rather than a hard browser limit, and does not itself measure dot counts emitted by any specific SVG halftone generator.

<span id="s2"></span>
> def approximate_polygon(coords, tolerance):
>     """Approximate a polygonal chain with the specified tolerance.
>
>     It is based on the Douglas-Peucker algorithm.
>
>     Note that the approximated polygon is always within the convex hull of the
>     original polygon.
>
>     Parameters
>     ----------
>     coords : (K, 2) array
>         Coordinate array.
>     tolerance : float
>         Maximum distance from original points of polygon to approximated
>         polygonal chain. If tolerance is 0, the original coordinate array
>         is returned.

Scope: Verbatim from `https://raw.githubusercontent.com/scikit-image/scikit-image/main/src/_skimage2/measure/_polygon.py` (HTTP 200). Establishes the exact geometric guarantees of Ramer-Douglas-Peucker polygon approximation in `scikit-image`: the approximated polygon lies within the convex hull of the original polygon, and every original point of the polygon lies within `tolerance` distance of the approximated polygonal chain. Note that the local `af_asset_cli_v2.py` prototype currently implements its own `rdp_simplify` rather than calling `scikit-image`'s `approximate_polygon`.
