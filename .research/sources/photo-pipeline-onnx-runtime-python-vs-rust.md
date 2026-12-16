---
kind: source
fetched: 2026-12-16T17:14:00Z
version: "Primary upstream README/pyproject/API docs for rembg, ort, onnxruntime-node, sharp, scipy.ndimage, imageproc, and didder fetched 2026-12-16"
source_url: https://raw.githubusercontent.com/pykeio/ort/main/README.md
status: active
---

# Worker Runtime & Imaging Library Scopes (`rembg`, `ort`, `onnxruntime-node`, `sharp`, `scipy.ndimage`, `imageproc`, `didder`)

Direct raw-file verification fetched via HTTP on 2026-12-16 UTC from upstream repositories and official API docs.

<span id="s1"></span>
> `ort` is a Rust interface for performing hardware-accelerated inference & training on machine learning models in the [Open Neural Network Exchange](https://onnx.ai/) (ONNX) format.
>
> Based on the now-inactive `onnxruntime-rs` crate, `ort` is primarily a wrapper for Microsoft's ONNX Runtime library, but offers support for other pure-Rust runtimes.

Scope: Verbatim from `https://raw.githubusercontent.com/pykeio/ort/main/README.md` (HTTP 200). Establishes that Rust `ort` wraps Microsoft's ONNX Runtime library (an inference binding, not an image-processing library); does not benchmark memory or wall-time differences.

<span id="s2"></span>
> numpy = "^2.3.0"
> pillow = ">=13.0.0,<14.0.0"
> scikit-image = "^0.26.0"
> scipy = "^1.16.3"
> onnxruntime = {version = "^1.23.2", optional = true}
> onnxruntime-gpu = {version = "^1.23.2", optional = true, markers = "sys_platform != 'darwin'"}
> onnxruntime-rocm = {version = "^1.22.0", optional = true, markers = "sys_platform == 'linux'"}
> cpu = ["onnxruntime"]

Scope: Verbatim dependency declarations from `https://raw.githubusercontent.com/danielgatis/rembg/main/pyproject.toml` (HTTP 200, lines 30–46 and 85). Directly proves that Python `rembg` runs on Microsoft's `onnxruntime` (CPU/GPU/ROCm extras) alongside `numpy`, `pillow`, `scikit-image`, and `scipy`.

<span id="s3"></span>
> # ONNX Runtime Node.js Binding
>
> ONNX Runtime Node.js binding enables Node.js applications to run ONNX model inference.
>
> npm install onnxruntime-node

Scope: Verbatim from `https://raw.githubusercontent.com/microsoft/onnxruntime/main/js/node/README.md` (HTTP 200, lines 1–10). Establishes that Microsoft provides an official Node.js ONNX inference binding (`onnxruntime-node`), so ONNX execution itself is available across Python (`onnxruntime`), Rust (`ort`), and Node.js (`onnxruntime-node`).

<span id="s4"></span>
> The typical use case for this high speed Node-API module is to convert large images in common formats to smaller, web-friendly JPEG, PNG, WebP, GIF and AVIF images of varying dimensions.
> It can be used with all JavaScript runtimes that provide support for Node-API v9, including Node.js (>= 20.9.0), Deno and Bun.
>
> dilate([width]) => Sharp: Expand foreground objects using the dilate morphological operator.
> erode([width]) => Sharp: Shrink foreground objects using the erode morphological operator.

Scope: Verbatim from `https://raw.githubusercontent.com/lovell/sharp/main/README.md` (HTTP 200, lines 5–11) and `https://sharp.pixelplumbing.com/api-operation/` (HTTP 200). Establishes that `sharp` supports Bun/Node and includes `dilate()` and `erode()` morphological operators alongside format conversion/resizing, while not purporting to be a multidimensional scientific array/morphology suite; specific absent primitives (such as `distance_transform_edt` or `binary_fill_holes`) were not independently proven absent across the entire npm ecosystem.

<span id="s5"></span>
> Multidimensional image processing (:mod:`scipy.ndimage`) ...
> Filters: `gaussian_filter`, `sobel`, `uniform_filter` ...
> Measurements: `center_of_mass`, `find_objects`, `label` ...
> Morphology: `binary_closing`, `binary_dilation`, `binary_erosion`, `binary_fill_holes`, `binary_opening`, `distance_transform_edt`

Scope: Verbatim function list from `https://raw.githubusercontent.com/scipy/scipy/main/scipy/ndimage/__init__.py` (HTTP 200). Establishes that `scipy.ndimage` directly supplies the exact filters, connected-component measurements, and morphological/distance-transform primitives used by the existing Python prototype.

<span id="s6"></span>
> # imageproc
> An image processing library, based on the `image` library.
>
> ## Goals
> A performant, well-tested, well-documented library with a consistent API, suitable for use as the basis of computer vision applications or graphics editors.
>
> ## Non-goals
> Maximum genericity over image storages or formats, or support for higher-dimensional images.

Scope: Verbatim from `https://raw.githubusercontent.com/image-rs/imageproc/master/README.md` (HTTP 200). Establishes that Rust has a dedicated MIT-licensed 2D image-processing ecosystem (`imageproc` + `image`) distinct from `ort` (inference); full function-by-function parity with `scipy.ndimage` + `scikit-image` + `rembg` pre/post-processing was not audited here.

<span id="s7"></span>
> didder is an extensive, fast, and accurate command-line image dithering tool. It is designed to work well for both power users as well as pipeline scripting.
> It is backed by my dithering library, and is unique in its correctness and variety of dithering algorithms. No online or offline tool I know of provides as many options, while being correct (linearizing the image, weighting channels by luminance).

Scope: Verbatim from `https://raw.githubusercontent.com/makeworld-the-better-one/didder/main/README.md` (HTTP 200, lines 10–11). Establishes directly from the author's README that `didder` linearizes inputs and weights channels by luminance.
