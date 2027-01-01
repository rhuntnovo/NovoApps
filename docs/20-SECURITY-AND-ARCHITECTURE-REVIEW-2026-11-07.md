# Architecture and security review — November 7, 2026

## Deployment completed

The user authorized proceeding. The tested security fixes are now deployed to
API, CMS/preview and account portal; versions and storage details are in docs/16.
Live checks confirm account DENY, CMS/preview SAMEORIGIN, CSP ancestors, nosniff
and no-referrer; oversized disposable sign-in input returns 413 and anonymous
content access remains 401. Nested preview configuration files are excluded from
the CMS build and no longer downloadable as rules. Hosted builds and storage
safety tests passed after this packaging correction.

The isolated `novoapps-drafts-staging` bucket is provisioned private, with public
development access disabled and no custom domains. The original staging backup
was reverified; 41 snapshot media objects and 2 conversion tools were seeded and
all 43 read back/checksum verified. Production/private/public media, databases,
curriculum and keys were not changed by staging setup. Staging D1 was not refreshed.
The prior local-only remediation notes below describe the state before deployment.
Strict script/connect CSP, real device/reviewer flows, offsite restore/recovery
and monitoring validation remain outstanding as described in ADR 0019.

## Remediation follow-up

At the user's request, local corrections now address the findings below:

- Shared streaming byte limits are enforced before parsing/cloning account input;
  account/course/media/AI/email handlers use the bounded reader and share reads.
  Tests cover oversized declarations, missing/understated lengths, cancellation,
  UTF-8 chunk boundaries, repeated reads and account integration.
- Account framing is denied; CMS/preview framing is same-origin only, preserving
  the embedded preview. Static/API headers add MIME-sniffing and referrer controls.
  The initial CSP limits ancestors/base/objects; a full script/connect policy is
  deferred until browser media/FFmpeg compatibility can be validated.
- Staging config no longer binds the production draft bucket. Its separate private
  bucket is not yet provisioned/seeded: staging remote operations fail until setup.
  Import tooling also refuses production draft writes even via explicit config;
  production verification and local emulation remain available. Tests enforce this.
- ADR 0019, AGENTS.md, current architecture guidance and hosting/email records now
  distinguish current hosting from historical local milestones and pending work.
  Account/email UI now distinguishes hosted links from local links.

These are source corrections, not deployed changes or a completed storage
migration. No credentials, cloud databases, existing media or curriculum were
changed. The native FFmpeg binary provenance limitation remains: npm signature
checks do not verify the separately downloaded binary; no binary was replaced
or certified during this work. The original findings below are retained as the
review record.

Remediation validation passed: 79 CMS/API/model tests plus 1 media-server test,
2 storage-target safety tests, 7 cloud-import tests, API/web TypeScript checks,
and hosted CMS/preview/account builds. Packaged `_headers` were checked for
account DENY, CMS/preview SAMEORIGIN, CSP ancestors and nosniff. The final account
and stream tests passed again after the last validation adjustment. No fresh
authenticated browser/device or production header check is claimed for these
undeployed corrections. Commands: `npm.cmd run test:cms`, `npm.cmd run
test:storage-safety`, `npm.cmd run test:cloud-import`, `npm.cmd run check:cms`,
and `npm.cmd run build:cms:hosted`.

## Conclusion and scope

The changes mostly preserve the intended application/data boundaries, canonical
curriculum, independent learner build, private draft/public release separation,
and server-side permissions. They are **not a complete documented production
readiness milestone**. Two medium-priority application security concerns and an
environment-isolation concern remain below. No critical or high-severity defect
was established in this review; that is not a security certification.

Reviewed the working-tree changes against commit `8e3d5ee`, the new untracked
hosting/configuration files, relevant architecture/ADR/milestone documents, and
the authentication, authorization, email, media, publication and cloud-copy paths.
This diff includes both the earlier assistant's changes and our subsequent
verification/dispatch fixes; Git alone cannot attribute every uncommitted line
to a particular assistant. The Copilot conversation was not available.

Live checks were read-only anonymous HTTPS requests. No live accounts, secrets,
email bodies, bearer links or database payloads were read. No deployments,
dependency updates, account changes or real email requests occurred in this
review. Source changes are limited to this report; a disposable reproduction
script lives in ignored `.wrangler` state.

## Findings, ordered by priority

### 1. Medium: request bodies can be parsed before the account size limit

Evidence: `services/api-worker/src/index.ts:60` and
`services/api-worker/src/auth.ts:93` call `request.clone().json()` to derive an
email-based rate-limit key. This happens before the 8 KiB account-body check in
`authHandler` (`auth.ts:225`) or the custom account JSON reader (`auth.ts:56`).
The latter reader also buffers the whole request before checking its length.

A local disposable 65,584-byte sign-in request with an oversized Content-Length
returned 413 **after one complete JSON parse**. The proof used fake bindings,
no external traffic and no real credentials. No memory exhaustion was attempted.

An unauthenticated client can force unnecessary buffering/parsing. Rate limits
bound repeated attempts per address/identity, but do not bound bytes consumed by
one request; non-browser clients can supply the accepted Origin header. This is
an availability/resource-cost risk, not a demonstrated authentication bypass.
The early email parsing is part of the hosting change; some buffer-before-check
helpers predate it.

Recommended correction: enforce a byte limit while reading the stream, before
JSON parsing or cloning, and share the validated parsed input with throttling
and handlers. Reject oversized Content-Length early as an additional check;
also handle absent/inaccurate lengths and multibyte UTF-8. Keep separate explicit
limits for account JSON, course JSON and media requests. Cloudflare explicitly
[recommends enforcing size limits before buffering bodies](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).

### 2. Medium defense gap: hosted account/CMS pages allow framing

Evidence: live responses for `app.novoapps.org/`, `cms.novoapps.org/` and
`cms.novoapps.org/preview/` contained neither CSP `frame-ancestors` nor
`X-Frame-Options`. The checked-in `_headers` files likewise omit these controls.
The account portal has `Cache-Control: no-store` and `Referrer-Policy:
no-referrer`; these are useful but do not restrict framing. CMS HTML also lacks
an explicit referrer policy and MIME-sniffing protection.

This leaves a clickjacking defense gap on sensitive administration/editor UI.
No authenticated clickjacking exploit was performed; SameSite cookies and
existing origin checks mitigate some scenarios and remain necessary.

Recommended correction: account pages should disallow framing; CMS policy should
permit its same-origin `/preview/` embedding while excluding other ancestors.
Use appropriate CSP `frame-ancestors` and a compatible X-Frame-Options policy;
do not apply a blanket DENY to the embedded preview. Add `nosniff` and deliberate
referrer policies. Introduce a broader script/connect/media CSP with browser
validation for FFmpeg workers/WASM, blob URLs, private API media and public R2.
See [MDN's framing policy reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors).

### 3. Medium operational risk: staging and production share draft media

Evidence: `services/api-worker/wrangler.production.jsonc:48` and the staging
bindings in `services/api-worker/wrangler.jsonc` use `novoapps-drafts`.
Doc 16 already acknowledges that this is not an environment-isolated bucket.
`tooling/cms-private-assets.mjs` imports objects using unconditional object puts;
this can overwrite a matching key, including common tool keys. Ordinary prepared
media writes use UUIDv7 filenames and conditional creation, which reduces normal
authoring collision risk.

This is not evidence that private media is public or that reviewers can cross
course boundaries. It means a staging import/restore/tool replacement can affect
production storage, contrary to an assumption of fully isolated environments.

Recommended correction: isolate staging before destructive tests or refreshes,
or define enforced separate prefixes/bindings and an explicit migration plan.
Do not rename/move existing production objects as part of an incidental fix.

### 4. Low: current operational guidance contradicts deployed reality

Doc 16 records deployed Workers and imported production databases. In contrast:

- `docs/NovoApps_Domain_and_Platform_Architecture.md:306` says the API still rejects
  non-loopback hosts and no public route exists; line 316 says it is not deployed.
- `docs/ADR/0004-d1-for-control-and-content.md:82` says no production database exists.
- AGENTS.md and several older milestones still describe local-only status without
  a final hosted milestone that clearly supersedes those current-state claims.
- The hosted account/email UI still includes localhost-only explanatory text.

The prior chat's deployment work and the user's subsequent authorization are
known; the missing Copilot transcript prevents auditing its original approvals.
This finding concerns inconsistent records, not an assertion of unauthorized work.
Consolidate a dated hosted milestone/ADR and update current-state guidance while
retaining historical milestone facts. Record remaining reviewer/device/backup/
recovery/monitoring validation explicitly rather than implying completion.

## Architecture alignment

| Requirement | Review result |
| --- | --- |
| Canonical content and stable IDs | No changed learner curriculum files or content migrations in the reviewed diff; preservation tests pass. |
| Independent Learning app | Directory and independent lock/build retained; no CMS app source imported into preview. |
| React/Preact boundaries | CMS/account roots stay React; preview/shared presentation stay Preact. |
| Offline-first learner | No startup/update implementation change in this diff; previous learner build and 30 offline/update/catalog tests passed in this session. Shared media presentation changes need physical-device coverage. |
| Control/content separation | Separate D1 bindings retained; provider-neutral production names match the naming clarification. |
| Private drafts/public curriculum | Private/public R2 bindings and reviewed immutable publication workflow retained; staging isolation caveat above. |
| Hosted access fails closed | Explicit hosted configuration validation; local bypass requires loopback and opt-in. Owner bootstrap remains local-only. |
| Server-side permissions | Provider/course/exact-locale grants, revocation checks and owner-only administration remain; unauthorized live content/media requests returned 401. |
| Verification/recovery | Hosted content/media require verified email; account/email administration remains available for owner verification setup. Native signup/reset routes remain unavailable; tests cover guarded workflows. |
| Secrets | Credentials remain write-only encrypted values with a separate master secret. Production recovery JSON is ignored by Git; its contents were not opened. Checked tracked paths contain no secret/state/dependency/build files. This was not a full historical secret scan. |
| Paid AI/review/publication | Activity reservation, explicit feature grants, review requirements and no automatic paid retry retained in reviewed paths and regression tests. |
| Crawler policy | Checked live endpoints have noindex headers; crawler policy is not access control. |
| Hosted readiness records | Partial/inconsistent: see finding 4; no claim of comprehensive production readiness. |

## Dependency and installed-module checks

Both independent dependency trees were checked against the current npm registry:

| Check | Root workspaces | Independent learner |
| --- | --- | --- |
| `npm audit --json` | 0 known advisories across all severities | 0 known advisories across all severities |
| `npm audit signatures` | 190 verified registry signatures; 97 verified attestations | 93 verified registry signatures; 48 verified attestations |
| Lockfile registry tarballs | No unexpected non-npm registry URLs; no missing integrity metadata | Same |

The root installed tree reported no dependency problems. Neither lockfile was
changed in the reviewed work. Inspected lifecycle metadata and relevant installed
installer code for esbuild/workerd/ffmpeg-static; the observed hooks install native
tools. No specific malicious behavior was established in that inspection.

Important limitation: `ffmpeg-static` downloads a native binary from its GitHub
release host; npm package signatures do not authenticate that separately fetched
binary. The inspected downloader does not perform an explicit checksum/signature
verification of that binary. This is a pre-existing supply-chain hardening gap,
not a new Copilot dependency addition. FFmpeg/Sharp remain authoring-side tools.

These results are advisory/provenance and targeted source checks, **not a full
malware/antivirus scan, byte-for-byte verification of every installed file, or an
audit of every transitive dependency's source/native binary**. A clean advisory
report and valid provenance do not prove a package harmless. No claim is made
about every Windows process or host compromise. See [npm's audit documentation](https://docs.npmjs.com/cli/audit.html/).

## Validation and remaining limits

Fresh checks passed: 75 CMS/API/model tests plus 1 native media-server test,
CMS/API TypeScript checks, and 7 cloud-import preparation tests. Paid/provider
requests were stubbed; the real workerd transport regression passed. Earlier
builds and learner checks are identified above rather than claimed as rerun here.

Read-only live checks: portal, CMS, preview and API health returned 200; anonymous
course/private-media reads returned 401. A local request-size proof confirmed
finding 1. No active exploit or production load testing was performed.

Not assessed: Cloudflare dashboard WAF/account permissions, R2 public-access
configuration via authenticated control-plane inspection, secret ACLs/recovery
copies, current offsite backup restoration, real reviewer browser sessions,
Android/Safari media/security flows, complete historical Git secrets, host malware,
or every line/binary of node_modules. The two functional bugs fixed earlier
(premature protected-course loading and skipped hosted email dispatch) are
already deployed and covered by regression tests; they do not establish that
all remaining hosted paths have browser coverage.

Recommended order: fix bounded request reading and framing protection, reconcile
the hosted runbook/ADR, then settle environment isolation before staging writes.
No remediation or deployment was made as part of this review.
