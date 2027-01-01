# ADR 0019: Hosted CMS and explicit security/environment boundaries

Status: Accepted for the current hosted pilot. November 7, 2026, America/New_York.
Security corrections are deployed and isolated staging media is provisioned and
seeded/verified. See docs/16 and docs/20 for deployment records.

The user proceeded with Cloudflare hosting in the prior session and authorized
deployment of verification/email fixes after CLI login. API, CMS/preview and account
portal are hosted at api/cms/app.novoapps.org. This supersedes earlier current-state
claims that CMS/D1 remain local; historical validation limits still apply.

Preserve the independent offline-first learner and separate control/content D1
(`access-control`/`course-content`). Providers remain content owners. Exact
provider/course/locale grants, revocation, global Super Admin checks, audit and
review requirements remain authoritative. Public signup stays closed; owner
bootstrap stays loopback-only. Hosted content/private media require verified email.
Account/email administration remains available for owner verification setup.

Hosted mode requires exact HTTPS origins, authenticated R2 storage, all bindings
and Worker Secrets. Incomplete configuration fails closed. Keep host-only Secure
HttpOnly cookies, trusted-origin CSRF checks and write-only encrypted credentials.
Bound JSON streams by bytes before parsing/throttling: account 8192 bytes,
course 1,000,000 bytes, AI settings 16,000 bytes and media 38 MiB, with existing
decoded asset limits retained. Cache bounded reads per request, not credentials.

Account pages deny framing; CMS/preview allow only same-origin framing. Initial
CSP limits frame ancestors, base URI and objects. A strict script/connect CSP
requires separate FFmpeg/WASM/worker/blob/media browser validation. Crawler
directives are not access control. Preview registers no service worker.

Production private media remains `novoapps-drafts`. Local emulation keeps existing
bucket/state names. Staging configuration targets `novoapps-drafts-staging`, now
provisioned private and seeded/verified from the original October 24 snapshot.
Existing staging D1 was not refreshed.
No cloud object is moved automatically. Import tools refuse remote production
draft writes and allow read-only production verification. Production authoring
continues through the authenticated API and immutable asset filenames.

Public approved releases remain in `novoapps-content`; drafts/private data never
belong there. Retain reviewed publication leases, immutable releases and conditional
latest-pointer updates. Publishing does not deploy the learner. Cloud D1 imports
remain sanitized and empty-target-only. Sensitive operational sync/recovery is
still future work.

Remaining work: real reviewer/device
flows, offsite restore/recovery rehearsal, monitoring/edge abuse controls and strict
CSP compatibility. Neither a working deployment nor the security review certifies
those checks complete. See docs/16, docs/19 and docs/20.
