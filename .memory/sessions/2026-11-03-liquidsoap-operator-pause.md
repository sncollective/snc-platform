# Operator hold: Liquidsoap stopped for quiet-box measurements

**Hold lifted 2026-12-01 by the operator.** Liquidsoap has not been restarted yet. It is to
be started when the playout and streaming reliability work begins, because the open
`pool/next` hot loop resumes as soon as it runs. The record below is the hold as it stood.

Recorded 2026-11-03. Operator Kevoun's direction was relayed by the NextUp Claude
planning resident (`nxuC`): stop only `snc-liquidsoap` in Compose project
`platform`, leave other services running, and keep Liquidsoap stopped until the
operator explicitly requests restart. Its periodic Garage `aws s3 cp` fetches
were interfering with paired floor-timing samples. Platform product work remains
held; this was a bounded infrastructure action.

## Verified action

Inspected container labels before acting: project `platform`, service
`snc-liquidsoap`. Stopped that exact container, without touching Compose/config
files or restart policy.

Post-stop Docker inspection:

```text
name=/snc-liquidsoap
project=platform
service=snc-liquidsoap
status=exited
running=false
exitCode=0
finishedAt=2026-11-03T17:34:54.929437727Z
restart=unless-stopped
```

Other platform containers remained running: Postgres, Garage, imgproxy, tusd,
Mailpit, SRS, Caddy. PM2 `api`, `web`, and `web-staging` remained online. The
requesting peer received the confirmed stop/status receipt.

## Standing recovery guard

**Do not restart Liquidsoap until explicit operator direction.** This includes
accidental starts from blanket `docker compose up`, `restart`, or
`scripts/dev/start-dev.sh` bootstraps. The unchanged `unless-stopped` policy is
not permission to resume it. Do not change other services or configuration to
implement this hold.

On an explicit restart request, first confirm the quiet-box measurement window
has ended and coordinate with fleet/NextUp; then start the existing container
and verify its status/health. No restart or automatic-resume job was scheduled.
