# Photo-treatment worker

A Python 3.12+ package for staged still-photo segmentation, procedural print
treatments, physical cuts, and palette matting. Core rendering needs only NumPy,
Pillow, and SciPy. ONNX inference is optional and always runs in a short-lived
subprocess so its native allocator RSS is reclaimed before rendering.

## Hermetic tests

From the repository root:

```sh
bun run test:photo-treatment
```

The tests use `FakeMaskProvider`; no model weights or native print binaries are
needed. Production selects native binaries in strict mode and fails closed when
one is missing. Non-strict `medium_engine="auto"` falls back to NumPy only when
the binary is absent; execution failures and timeouts remain typed failures.
`medium_engine="numpy"` and `medium_engine="clean-room"` are explicit local/CI
choices.

## Staged ABI

`supervisor.py` reads `<work>/job.json`, invokes one worker attempt, and emits one
big-endian length-prefixed JSON report. Inputs live under `<work>/input`; outputs
and `report.json` live under `<output>`. Paths are confined regular files and
images are bounded before decoding.

`worker.py` takes an OS lock at `/run/snc-photo-treatment/worker.lock` (override
with `PHOTO_WORKER_LOCK_PATH`). A per-job container must receive that directory
as a host-shared bind mount; a container-private lock does not serialize jobs.
The supervisor forwards `--wait-lock` (or `PHOTO_WORKER_LOCK_TIMEOUT_S`) to the
worker for bounded lock waits instead of the default fail-fast behavior.

## LAN HTTP bridge

`bridge.py` exposes `GET /v1/health` and `POST /v1/jobs` on the private LAN. It
has no PostgreSQL or object-storage client: the API transfers bounded source and
mask bytes, and the bridge returns a signed framed report/artifact bundle. Start
it with `PYTHONPATH=workers/photo-treatment python3 -m snc_photo_treatment.bridge`.

Both sides require `PHOTO_WORKER_SECRET` (at least 32 characters).
`PHOTO_WORKER_WALL_SECONDS` defaults to 120 and `PHOTO_WORKER_LOCK_TIMEOUT_S` to
30; the lock timeout must be smaller than the wall deadline. The listener
defaults to `0.0.0.0:8787` and can be moved with `PHOTO_WORKER_BRIDGE_HOST` and
`PHOTO_WORKER_BRIDGE_PORT`. Requests require a timestamped HMAC signature,
content digest, and single-use nonce before the single worker slot or request
body is acquired. Production deployment must place the listener on HTTPS or an
encrypted private LAN.

The default image manifest pins only `u2net`, `u2netp`, and `u2net_human_seg`.
Detector-first weights are deliberately absent until their primary license and
weight/dataset evidence is admitted to the research study. Real providers reject
unpinned weights and hash mismatches before inference.

## Offline CLI

```sh
PYTHONPATH=workers/photo-treatment python3 -m snc_photo_treatment.cli \
  --inputs ./photos --palette ./palette.json --out ./bundle \
  --pack shoebox --skip-medium cmyk-newsprint
```

Photos are decoded, segmented, rendered, and released one at a time. Variant seeds
use the source digest and canonical variant key, so batch order cannot change output.
