# The caller must supply an immutable digest, for example
# python:3.12-slim@sha256:<digest>. Floating production bases are rejected.
ARG BASE_IMAGE
FROM ${BASE_IMAGE}
ARG BASE_IMAGE

ARG U2NET_SHA256
ARG U2NETP_SHA256
ARG U2NET_HUMAN_SEG_SHA256
ARG DIDDER_URL
ARG DIDDER_SHA256
ENV LANG=C.UTF-8 TZ=UTC HOME=/tmp \
    PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    PHOTO_STRICT_NATIVE_ENGINES=1 \
    PHOTO_MODEL_MANIFEST=/opt/models/models-manifest.json \
    PHOTO_MODEL_ROOT=/opt/models

RUN case "${BASE_IMAGE}" in *@sha256:*) ;; *) echo 'BASE_IMAGE must be digest-pinned' >&2; exit 1 ;; esac \
    && test -n "${U2NET_SHA256}" && test -n "${U2NETP_SHA256}" \
    && test -n "${U2NET_HUMAN_SEG_SHA256}" && test -n "${DIDDER_URL}" && test -n "${DIDDER_SHA256}" \
    && apt-get update && apt-get install --no-install-recommends -y ca-certificates wget gimp gmic \
    && rm -rf /var/lib/apt/lists/* \
    && wget -q -O /tmp/didder "${DIDDER_URL}" \
    && echo "${DIDDER_SHA256}  /tmp/didder" | sha256sum -c - \
    && install -m 0555 /tmp/didder /usr/local/bin/didder && rm /tmp/didder

WORKDIR /opt/photo-treatment
COPY pyproject.toml ./
COPY snc_photo_treatment ./snc_photo_treatment
RUN pip install --no-cache-dir '.[onnx]' \
    && mkdir -p /opt/models /work/input /output /run/snc-photo-treatment \
    && wget -q -O /opt/models/u2net.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx \
    && wget -q -O /opt/models/u2netp.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx \
    && wget -q -O /opt/models/u2net_human_seg.onnx https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net_human_seg.onnx \
    && echo "${U2NET_SHA256}  /opt/models/u2net.onnx" | sha256sum -c - \
    && echo "${U2NETP_SHA256}  /opt/models/u2netp.onnx" | sha256sum -c - \
    && echo "${U2NET_HUMAN_SEG_SHA256}  /opt/models/u2net_human_seg.onnx" | sha256sum -c - \
    && printf '%s\n' '{"models":[' \
       "{\"model_id\":\"u2net\",\"filename\":\"u2net.onnx\",\"sha256\":\"${U2NET_SHA256}\",\"license\":\"Apache-2.0\",\"dataset_terms_ref\":\"photo-pipeline-model-datasets-and-commercial-terms\"}," \
       "{\"model_id\":\"u2netp\",\"filename\":\"u2netp.onnx\",\"sha256\":\"${U2NETP_SHA256}\",\"license\":\"Apache-2.0\",\"dataset_terms_ref\":\"photo-pipeline-model-datasets-and-commercial-terms\"}," \
       "{\"model_id\":\"u2net_human_seg\",\"filename\":\"u2net_human_seg.onnx\",\"sha256\":\"${U2NET_HUMAN_SEG_SHA256}\",\"license\":\"Apache-2.0\",\"dataset_terms_ref\":\"photo-pipeline-model-datasets-and-commercial-terms\"}" \
       ']}' > /opt/models/models-manifest.json \
    && chmod 0555 /opt/models /opt/photo-treatment /opt/photo-treatment/snc_photo_treatment \
    && chmod 0444 /opt/models/* /opt/photo-treatment/pyproject.toml /opt/photo-treatment/snc_photo_treatment/*.py \
    && chown -R 65532:65532 /work /output /run/snc-photo-treatment

USER 65532:65532
ENTRYPOINT ["/usr/local/bin/python3", "-m", "snc_photo_treatment.supervisor"]
