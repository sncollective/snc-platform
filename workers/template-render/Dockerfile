# BASE_IMAGE is supplied by scripts/build-template-worker.ts as a digest-pinned
# immutable image. There is intentionally no floating/default production image.
ARG BASE_IMAGE
FROM ${BASE_IMAGE}

ARG BUN_VERSION=1.3.12
ENV PATH=/opt/bun:/usr/local/bin:/usr/bin:/bin \
    LANG=C.UTF-8 \
    TZ=UTC \
    HOME=/tmp

# Provisioning is the only phase allowed to install dependencies. The runtime
# create policy has no network and never runs a package manager.
RUN apt-get update \
    && apt-get install --no-install-recommends -y ca-certificates wget unzip passwd \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /opt/bun \
    && wget -q -O /tmp/bun.zip "https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/bun-linux-x64.zip" \
    && unzip -q /tmp/bun.zip -d /opt/bun \
    && mv /opt/bun/bun-linux-x64/bun /opt/bun/bun \
    && rm -rf /tmp/bun.zip /opt/bun/bun-linux-x64 \
    && chmod 0555 /opt/bun/bun

RUN printf 'template:x:65532:65532::/tmp:/usr/sbin/nologin\n' >> /etc/passwd \
    && printf 'template:x:65532:\n' >> /etc/group

WORKDIR /opt/template-render
COPY package.json ./package.json
COPY bun.lock ./bun.lock
COPY src/supervisor.py ./src/supervisor.py
COPY src/probe-worker.py ./src/probe-worker.py
COPY src/pdf-inspection-probe.ts ./src/pdf-inspection-probe.ts
COPY src/typst-worker.ts ./src/typst-worker.ts
COPY src/typst-wrapper.typ ./src/typst-wrapper.typ
COPY template-pdf-inspection.bundle.js ./template-pdf-inspection.bundle.js
RUN /opt/bun/bun install --frozen-lockfile --ignore-scripts --cwd /opt/template-render

# This directory is immutable in the final image. The later ABI checkpoint adds
# its pinned JS worker and wrapper through explicit COPY entries.
RUN mkdir -p /opt/template-render/src /output \
    && chown -R 65532:65532 /opt/template-render /output \
    && chmod 0555 /opt/template-render /opt/template-render/src \
    && chmod 0444 /opt/template-render/package.json /opt/template-render/bun.lock /opt/template-render/template-pdf-inspection.bundle.js /opt/template-render/src/*.py /opt/template-render/src/*.ts /opt/template-render/src/*.typ

USER 65532:65532
ENTRYPOINT ["/usr/local/bin/python3", "/opt/template-render/src/supervisor.py"]
