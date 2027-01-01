# Cloud CMS Storage and Publishing Preparation

## Current environment safety (November 7, 2026)

API/account/CMS are hosted; ADR 0019 supersedes historical local-only current-state
claims. The security corrections in docs/20 are deployed and live-verified.
Production draft media remains in private `novoapps-drafts`. Staging config now
targets `novoapps-drafts-staging`, created private with an Eastern North America
location hint. Public r2.dev access is disabled and there are no custom domains.
The original October 24 staging backup passed verification (8 database snapshots,
177 files). Its 41 media objects plus 2 conversion tools were seeded and all 43
objects read back and SHA-256 verified. Existing staging D1, local emulation and
production objects were not changed; this is not a refresh of staging databases.

`cms-private-assets.mjs` refuses remote writes to `novoapps-drafts`, including via
explicit target config. Production verification is still supported using the
reviewed private target config and `--verify`. Remote imports target only isolated
staging media. Run `npm.cmd run test:storage-safety` for these safeguards.
Provisioning/copying requires its own coordinated plan; do not copy active data
or restore over current state without preserving it. No public R2 change occurs.

Security deployment versions: API `9d1c98bc-d65f-40bb-ae1d-5ed1bbc008b2`, CMS
`80ef68ca-9dd8-4c4e-8866-07df91441174`, account portal
`324a480d-ad32-4498-a5e2-0904697a30ae`. Live HTML confirms account DENY and CMS/
preview SAMEORIGIN framing policies, CSP ancestors, nosniff and no-referrer.
API oversized disposable sign-in input returns 413; anonymous content returns 401.
The CMS build excludes copied preview `_headers`/`_redirects` from downloadable
assets; root CMS header configuration covers the preview.

Date: 2026-10-23 (verification completed 2026-10-24 UTC). Original step 3 status:
private storage preparation only. A later first-hosted-deployment status is recorded
at the end of this document.

## Resources and Data Boundary

On December 24, 2026 the staging D1 snapshot moved to provider-neutral databases.
Re-exported schema and rows matched both originals and passed integrity and foreign-key checks.
The original prefixed databases remain unbound for recovery. No production data was imported.
Use the names and IDs below for staging D1.

| Resource | Purpose | Cloud Identifier |
| --- | --- | --- |
| `access-control-staging` | Private account/permission staging copy | `bef4a94f-9363-4832-af4a-bbff32fd1357` |
| `course-content-staging` | Private curriculum/revision staging copy | `64aabc28-4e7b-4435-bab3-0433003fec69` |
| `novoapps-drafts` | Private images, narration and media conversion tools | R2 bucket; public development URL disabled, no custom domains |
| `novoapps-content` | Existing approved public releases | Existing bucket retained; no public writes during this milestone |

D1 and R2 use Eastern North America location hints; these are placement hints,
not a legal residency guarantee. These are D1 databases, not Durable Objects.
No user backup bucket was changed. Cloud resource identifiers are configuration,
not credentials. `wrangler.jsonc` records bindings; staging has
`LOCAL_AUTHORING=false`, no hosted origins, and retains the API's loopback denial.

The user explicitly approved copying private draft curriculum, media, account
emails, password hashes and permissions. Live sessions, verification tokens,
publication leases and API keys were excluded. Existing account IDs, grants,
curriculum wording, Scripture, stable IDs and revision history were preserved.
This is a **point-in-time staging copy**, not synchronization or the active
authoring source. Subsequent local edits are not automatically copied to cloud.

## Try the Storage Backend Locally

Save pending edits and stop the existing launcher with Ctrl+C. From the repository root:

```powershell
cd C:\Development\NovoApps
npm.cmd run dev:cms:storage
```

Open http://127.0.0.1:5176/ and sign in with the same account credentials, then
open Content Studio at http://127.0.0.1:5174/. The header/banner says **Storage
Sandbox**. Use 127.0.0.1 consistently. Ports 5174/5175/5176/8787 must be free.

- Daily `dev:cms:auth`: primary local D1 plus native filesystem media helper.
- `dev:cms:storage`: separate local D1/R2 emulator state under
  `services/api-worker/.wrangler/state/storage-sandbox/`; no native media helper.
- First initialization makes/verifies a backup, copies primary D1 without sessions,
  and seeds private media/tools. Later starts retain sandbox edits and skip unchanged
  media. A marker records its source backup; incomplete preexisting state is refused.
- Sandbox Publish writes only to emulated local R2, even though destination labels
  use the real bucket names. This does not activate public course content. Published
  URLs retain the configured public origin and are not a local release browser.
- Sandbox edits, invitations and accounts do not update the daily CMS or cloud.
  This copy is not automatically refreshed. Do not use it for irreplaceable authoring.
- Stop it and run `npm.cmd run dev:cms:auth` to return to the daily dataset.

The launcher creates ignored `.dev.vars.storage` with a separate authentication
secret; it never copies an API key. Users enter AI settings again if needed.
Keep generated configuration private. A lost auth secret requires fresh sign-in,
not deletion of accounts or curriculum.

## Media and Publication Design

R2 mode removes the Node filesystem/Sharp/FFmpeg subprocess dependency from hosted
request paths. Existing daily local mode retains that helper. Owners prepare images
with browser Canvas (768/384 pixel variants), and manually recorded WebM/MP4 audio
with a single-thread FFmpeg Web Worker (mono Ogg/Opus). Marin-generated Opus is
stored directly. The API checks encoded dimensions/format, size, ownership and
permissions; immutable media paths use provider UUID, primary-course UUID,
language/locale, page/block and UUIDv7 asset names. Drafts remain private.

The pinned FFmpeg core is fetched on demand through owner-only authenticated R2
routes, about 31 MB on first recording conversion; it remains loaded during the
session and is released after inactivity. It is absent from learner bundles and
CMS static assets. First-use conversion needs connectivity; long recordings are
bounded to ten minutes. This does not make the CMS an offline editor. See the
CMS third-party notices for the core license and upstream source links.

Private reads stream through API authorization, use no-store and support byte
ranges. Reviewers can read media referenced by their allowed modules but cannot
upload, access tools, change destinations, generate paid media or publish.

Publication retains explicit saved/reviewed source checks and actor attribution.
The Worker acquires a 15-minute D1 lease, verifies all referenced private objects,
copies exact bytes into an immutable provider/course/locale/module release, writes
course JSON and checksums, rechecks revisions and conditionally replaces
`latest.json` **last**. Competing invocations and failed uploads leave the previous
pointer active. Crawler exclusions remain at the public bucket root. R2 publishing
still does not deploy or update the learner's bundled offline catalog.

D1/R2 are not one transaction. A crash can leave unreferenced private/public
objects or a preparing audit record. If bookkeeping/lease cleanup fails after
activation, the response reports `auditPending`; a complete live release remains
active. Reconciliation, orphan retention/cleanup and operational monitoring are
required before production. No automatic deletion or reconciliation job exists.

## Migration and Recovery Evidence

The approved cloud copy used verified backup
`cms-backup-20261024T013643Z-661e93d3.zip` (SHA-256
`d86b6922c54ddea4be55597c40cb8be7ffaa6f1a1c1ffa1eae1629da6c1f6d00`).
Its private manifest, SQL and verification exports are ignored under
`services/api-worker/.wrangler/cloud-imports/step3-20261024/`.

`cms:cloud:prepare` extracts a verified archive, selects only primary `state/v3/d1/`
snapshots, applies additive migrations to copies, preserves IDs/text and removes
ephemeral rows. It fingerprints all table contents and rehearses restoration.
`cms:cloud:d1` refuses nonempty targets, imports the fixed staging databases only,
exports them again and compares every row fingerprint plus foreign keys. It does
not merge data or overwrite an existing cloud database. `--remote` is explicit.
`cms-private-assets.mjs` uses only `novoapps-drafts`; remote use requires an explicit
verified manifest. All 43 cloud objects were read back and SHA-256 matched.
No public bucket content was uploaded during validation.

Do not rerun import as a refresh: the targets are now populated. Before hosted
cutover, freeze authoring, make new backups, compare post-snapshot changes and
plan a verified refresh/merge into preserved targets. Existing staging content
must never silently replace newer local work.

`cms:backup` includes daily and nested sandbox D1/R2 state; it does not export
remote resources. Keep verified source ZIP/manifests and cloud exports/media
backups in private storage, with credentials managed separately. No remote
backup schedule or disaster-recovery guarantee is introduced here.

## Validation and Next Milestone

All 60 automated CMS/API/media/backup/cloud-import tests and CMS builds pass. Disposable
real local Wrangler D1/R2 plus Chrome exercised WebP preparation, actual WebM/Opus
and MP4/AAC conversion, protected byte-range playback, Worker publication and
existing invitation/session/reviewer flows. All paid AI calls were stubbed.
Cloud D1 round trips and all private-object checksums passed. No physical Safari
or Android device conversion/session test has been performed for this backend.

Before hosted reviewer access: email verification/invitation delivery and account
recovery, hosted credential policy, HTTPS/Secure cookies/exact origins, distributed
abuse limits, provider author/publisher roles, audit/reconciliation and remote
backup/cutover plans. Benchmark real devices and Worker CPU/subrequest budgets;
large module publication may exceed free-plan limits. No paid plan was enabled.
Deploy protected staging only after those decisions and checks; keep public
learner delivery independent.

References: [D1 import/export](https://developers.cloudflare.com/d1/best-practices/import-export-data/),
[R2 Worker API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/),
[Worker limits](https://developers.cloudflare.com/workers/platform/limits/),
[FFmpeg WASM architecture](https://ffmpegwasm.netlify.app/docs/overview/).

The final local recovery archive is
`cms-backup-20261024T021451Z-ec0694fc.zip` in the ignored backup directory:
14 verified SQLite snapshots, 228 files, including both datasets and sandbox R2
blobs. Every archived file passed read-back SHA-256 verification.


## Startup Troubleshooting

The launcher reserves the editor port throughout initialization, then hands it to
Vite only once the API is ready. A second launch fails before database commands
run. Start only one CMS launcher at a time; an agent-started instance also counts.
If the CMS is already running, open its sign-in URL rather than starting it again.

Setup now names the failing operation (for example, applying CONTROL_DB migrations)
and preserves stderr diagnostics even for JSON-producing commands. A generic
Wrangler internal error occurred when two setup commands started concurrently;
it did not require resetting either database. Never delete sandbox/daily state as
a first response. `npm.cmd run test:cms-launcher` exercises real port contention,
release and subprocess error reporting without touching CMS data.


The [AI credentials/activity milestone](17-SUPER-ADMIN-AI-AND-ACTIVITY.md) now adds
encrypted provider settings, scoped generation and usage/reconciliation tables to
control D1. It has not been copied to remote staging. Cloud-copy preparation
preserves activity but excludes current credential ciphertext/nonce/key-version
and credential reference; configure credentials separately after a future import.
The staged snapshot remains dated and must not overwrite newer local authoring.

The [local account email/recovery milestone](18-ACCOUNT-EMAIL-AND-RECOVERY.md)
adds verification/reset/invitation previews without external sending or deployment.
Future cloud preparation resets copied account email-verification flags so local
preview actions are not trusted as proof of actual mailbox ownership. Stable user
IDs/passwords/grants remain preserved; current local/staging data is not refreshed.

## Production D1 data copy (2026-11-07)

New provider-neutral production databases were created:

| Resource | Purpose | Cloud identifier |
| --- | --- | --- |
| `access-control` | Shared identities, invitations, grants, audit, and platform control | `95b23278-252a-4591-a089-12ea62fa5228` |
| `course-content` | Shared multi-provider courses, revisions, reviews, and publication metadata | `d45b595f-a893-4ee1-ae41-6257f906b036` |

Both were placed in Eastern North America and imported from verified local backup
`cms-backup-20261107T013819Z-ada8395c.zip` (SHA-256
`c83496d2719b716448b5312a51cec775c29e64abf3fd1674ef36aa0754a0c887`). The import
used the explicit empty-target-only production config under the ignored
`.wrangler/cloud-imports/access-control-course-content-prod-20261107/` directory.
Remote exports matched every prepared row hash and passed foreign-key checks. The
sanitized control copy excludes sessions, verification tokens, publication leases,
queued email, AI/email credential ciphertext, and resets copied `email_verified`
flags to false. Migration `0003_platform_request_limits.sql` was recorded in the
snapshot, but its `platform_request_limits` table was omitted by the sanitizer.
Idempotent repair migration `0004_ensure_platform_request_limits.sql` was applied
to production `access-control` on 2026-11-07 and the table was verified.

All 43 private objects from the verified backup manifest were read from
`novoapps-drafts` and checksum-matched; no asset was uploaded or overwritten.
This verifies the current production DB/media references against the shared private
bucket, but does not create an environment-isolated R2 bucket.

## First hosted deployment (2026-11-07)

Worker `novoapps-api` is deployed to `https://api.novoapps.org` with the production
D1/R2 bindings above, `HOSTED_CMS=true`, exact HTTPS app origins, a one-minute
outbox cron, and `workers_dev=false`. Worker Secrets `BETTER_AUTH_SECRET` and
`AI_CREDENTIAL_MASTER_KEY` were generated for this production Worker and uploaded
without putting values in Wrangler vars or source. Their private local recovery
copy is ignored at `services/api-worker/.wrangler/production-secrets.json`; keep a
separate secure backup because loss of the encryption master key makes encrypted
credentials unrecoverable.

Static Workers `novoapps-cms` (`https://cms.novoapps.org`) and `novoapps-platform`
(`https://app.novoapps.org`) are deployed. The CMS includes its preview at
`/preview/`; the account portal and CMS call the shared API under `/platform` and
`/cms`. API health reports hosted mode, platform account status is reachable, and
credentialed preflight succeeds for both exact origins. The anonymous CMS API
smoke check remains unauthorized. No owner sign-in, actual Mailgun send, invitation
click-through, or reviewer session was performed during deployment.

The production identity snapshot has 2 account records, 1 admin, 1 active course
grant, and no pending invitations. Because local verification is not proof of
mailbox ownership, all copied accounts are unverified and hosted CMS/private-media
access remains blocked until real email verification. Sign in as the imported
administrator at `https://app.novoapps.org`, configure Mailgun in Email Settings,
request and complete verification, then test access using a disposable/reviewed
account. Email credentials and queued email were not imported. The owner must
re-enter and enable Mailgun in the hosted portal; until then, password reset and
invitation/verification delivery return a configuration error. Never send the key
in chat.

The existing `nvi-*-staging` databases and their point-in-time state were not changed.

## Post-deployment review (2026-11-06 America/New_York)

Read-only HTTPS checks returned 200 for the account portal, CMS, embedded preview,
API health and account status. Health reports hosted mode and ready credential
storage; account status now reports Mailgun. This confirms provider selection,
not inbox delivery or a particular account's verification/permissions.

The portal requested the owner's CMS course list before email verification,
producing the generic permission error immediately after successful sign-in.
Its Content Studio link also checked `emailMode === 'external'`, although a
configured provider reports `mailgun` or `cloudflare`. The local correction adds
an explicit hosted verification requirement to account status, postpones course
loading until verified, and retains account/email administration for verification
setup. API content and private-media verification checks remain enforced.

Validation passed: 74 CMS/API/model tests, 1 media-server test, 7 cloud-import
tests, CMS/API type checks, hosted client builds, the independent learner build,
and 30 learner offline/update/catalog tests. The real workerd email transport
test uses stubbed outbound I/O. No live sign-in, email send, database change or
deployment was performed during this review. The correction still needs API and
platform deployment; real mailbox verification and reviewer browser validation
remain outstanding. Earlier dates in this document use UTC.
