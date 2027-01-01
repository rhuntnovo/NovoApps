# Learning without email and measuring offline use

Implementation plan · 1 January 2027 · Repository baseline `c1e3113`

## Decision

Keep **Open course** available without an account for material approved for public distribution. Offer **Share usage counts** separately, off by default. A learner can decline, study offline, and save a place on the phone. Someone teaching a group can use the same public course without registering each participant.

For the first pilot, measure just two things among participating browsers. How many browser installations first reported use? How many reported opening a course on a given day? A random local identifier can answer these questions without a registration form, password, email, phone number or separate registration request.

Call this **account-free, pseudonymous measurement**. A persistent ID links activity over time. One shared phone may serve a whole group, while one person may use multiple browsers. Clearing storage or changing origin creates a new installation. Opening the website counts even without installing a home-screen icon. Never report these figures as unique people, confirmed Android installs, attendance, learning outcomes or the total population reached.

Keep verified access for restricted material and administration. If a course must remain private yet accessible without email, that requires a separate entitlement decision. An easily copied installation ID cannot prove access rights. Do not quietly move protected lessons into the public bundle.

## Current implementation and reuse

This review covers tracked source, configuration and migrations. It does not establish which migrations have run remotely or how many prospective learners have working email. Validate that assumption with facilitators and learners, including people sharing phones or using a borrowed device.

| Area | Current behavior | Reuse and boundary |
|---|---|---|
| Public Learning | [main.tsx](../newvines-learning/src/main.tsx) renders the Preact App directly without `VITE_LEARNING_API`. The normal Vite build bundles approved bilingual releases for courses.novoapps.org. | Keep this existing email-free path. Observe successful course display in [App.tsx](../newvines-learning/src/App.tsx), outside the shared renderer. |
| Staging Learning | With the API configured, [Library.tsx](../newvines-learning/src/Library.tsx) opens the account-backed library on courses-test.novoapps.org. It checks package SHA-256 and rechecks user, access and release before switching caches. | Preserve restricted downloads. Use a synthetic public fixture locally to test the guest journey. A staging shell opening alone says nothing about course use. |
| Authoring and delivery | React CMS, Preact preview, shared content model/runtime, Hono API, content D1 and private R2 drafts. Publication and learner release promotion are separate. | Reuse stable provider and primary course identities across translations and presentations. Keep analytics out of CMS saves, preview, curriculum JSON, publication and media. |
| Identity | [Better Auth](../services/api-worker/src/auth.ts) uses email/password and cookie sessions. Account portal handles invitations, verification and recovery. Trusted loopback authoring is separate from authenticated local modes. | Keep verified hosted access, Super Admin and exact provider/course/locale grants. Preserve closed native signup, production learner signup and remote owner bootstrap. |
| Learner access | Staging registration requires configured account email delivery and owner setup. [Learner routes](../services/api-worker/src/learners.ts) enforce verified access, requests, invitations, approvals, registered-user policy and revocation. | Even “All Verified Accounts” requires verification. Event history records access actions and download starts. It cannot show a completed transfer or study. |

### Where offline state lives

- [Build script](../newvines-learning/scripts/build-service-worker.mjs) generates a release manifest. The [service worker](../newvines-learning/public/sw.js) precaches required files together, tolerates optional media failures, serves same-origin GETs from the release cache and supports ranged audio. An incomplete core install leaves the working release intact. POSTs bypass this cache.
- Staging uses Cache Storage entries in `learner-index` and `learner-package-*` for grants and files. Renewal checks the release and user. Revocation takes effect on refresh or offline expiry, which defaults to 90 days. Sign-out clears downloads. Keep these rules intact.
- `localStorage` remembers `novoapps.learning.edition`. [lessonResume.ts](../newvines-learning/src/pwa/lessonResume.ts) consumes a one-time `sessionStorage` handoff during updates. Neither provides durable study history.
- [Architecture](02-LEARNING-CMS-ARCHITECTURE.md) anticipates IndexedDB. The current learner source has no IndexedDB database, migrations or sync queue to extend. Introduce native IndexedDB only for small structured records. Keep files in Cache Storage. Browser storage can disappear, and public, staging and account origins cannot share it directly.
- Keep startup independent of storage upgrades, network checks and uploads. Preserve the user-controlled [update flow](../newvines-learning/src/pwa/updateManager.ts). Await pending local saves before activating an update, never an upload. Keep build, course, asset, local schema and event schema versions independent.

## D1 inventory

The numbers below identify files in [control migrations](../database/control/migrations) and [content migrations](../database/content/migrations). Control uses `access-control-local`, `access-control-staging`, `access-control`. Content uses `course-content-local`, `course-content-staging`, `course-content`. Local storage sandbox state has a separate persistence path. Verify applied migrations per target before rollout.

| Migration | Control D1 | Content D1 |
|---|---|---|
| 0000 | `auth_user`, `auth_session`, `auth_account`, `auth_verification`, `platform_setup`, `platform_admin`, `cms_invitation`, `cms_grant`, `platform_audit` | `cms_courses`, `cms_modules`, `cms_page_revisions`, `cms_pages` |
| 0001 | `cms_ai_settings`, `cms_ai_grant`, `cms_ai_activity`, `cms_ai_artifact`, `cms_ai_reconciliation_event` | `cms_providers`, provider ownership, source links, headings and translation review fields |
| 0002 | `platform_email_settings`, `platform_email_outbox` | Unique module-number index per course |
| 0003 | `platform_request_limits` | `cms_module_structures` |
| 0004 | Idempotent repair for `platform_request_limits` | Revision actor `created_by` |
| 0005 | `learner_course`, `learner_access`, `learner_event` | `cms_media_assets`, `cms_publication_leases`, `cms_publications` |

There is no dedicated installation, study progress, profile or feedback table. `learner_access.email` and `learner_event.actor` are required. Do not invent email addresses, create shared guest accounts, relax foreign keys or mix usage into security audit, email or paid AI records.

## First increment — one queue, one endpoint, one table

### 1. Record only useful observations

After an affirmative, localized choice, create a random installation UUID using the browser's existing `crypto.randomUUID()` pattern. Generate once inside a read/write transaction so two tabs converge. Use this opaque ID only for counting. Never derive it from an account, device attributes or network address.

| Observation | Trigger | Counting rule |
|---|---|---|
| `first_seen` | First foreground use after opting in, including an offline start | Once per local ID. This dates participation, possibly long after actual installation. |
| `course_open` | First successful display of an eligible public course that UTC day | Once per installation, provider and primary course per day. Collapse language switches, Guided/Self Paced changes, refreshes and repeated renders. |

Start with these daily indicators. They cannot measure session frequency or time spent. Do not trigger on prefetch, service worker install, failed loads, CMS preview, private library refresh or download. Resolve editions through a reviewed public catalog mapping. Skip unknown mappings. Never send content, page answers, profile identifiers, precise times, location, email, user agent or referral URLs.

### 2. Persist and deliver without blocking learning

Use a versioned learner-owned IndexedDB database with `settings` and `outbox` stores. Keep consent version, installation ID and the latest recorded day per course in settings. Atomically update markers and enqueue the observation with a deterministic key from its counting rule. Keep the same key on retry. If storage is blocked, full or unavailable, skip measurement and continue learning. Never generate a fresh ID per page view.

Proposed pilot limits are 100 pending records, 30 days offline and 20 records per upload. Drop expired records, then oldest excess course observations first. Explain that long disconnections can lead to undercounting. Use foreground startup after render, return to visibility and online events to attempt one small batch. No polling, background sync dependency or mandatory network on exit.

Send JSON with credentials omitted, no referrer and no caching. Delete only acknowledged keys after a committed write, including duplicates. Retry transient failures with capped exponential backoff and jitter, respecting 429 delays. Split oversized batches, discard individually rejected invalid records, and pause on a disabled endpoint. A lost response must be safe to replay. Opting out stops collection, cancels pending sends where possible and clears local analytics state without clearing lessons or progress. Explain that previously received records expire separately.

### 3. Receive counts in the existing Worker

Propose `POST /platform/v1/learning/usage` mapped to `/api/v1/learning/usage`. Use a dedicated, default-off usage flag and exact HTTPS reporting origin per environment. Keep this separate from `LEARNER_ORIGIN`, which also affects registration. Enabling production reporting must never enable production signup or switch the public build to Library mode. Use a separate optional build setting for the reporting URL.

[Worker middleware](../services/api-worker/src/index.ts) currently restricts learner origins to library/download reads, restricts writes to CMS/account origins and runs email outbox processing after requests. Handle only this exact POST and its OPTIONS preflight after hosted configuration checks, before credentialed middleware, email processing and authenticated learner routes. Respect [deployment validation](../services/api-worker/src/deployment.ts), reject missing or mismatched origins and unexpected credentials, allow only JSON and return no-store responses without credentialed CORS. Leave all other route guards unchanged.

Reuse Hono, Zod strict validation, [bounded JSON](../services/api-worker/src/request-body.ts), prepared D1 statements and the existing request-limit pattern. Cap the stream at 8 KiB before parsing. Validate version, UUID, allowed event shapes, catalog pairs and dates. Reject impossible dates and handle clock skew explicitly. Treat reports as untrusted estimates. Origin checks alone cannot prevent fabrication. Bound global and per-source traffic and storage, avoid raw identifiers in logs, and review edge logs and rate-limit retention before the pilot.

Add one forward-only control migration, tentatively `0006_learning_usage.sql`, and update [control schema](../database/control/schema.ts). Suggested `learning_usage` fields are installation ID, kind, UTC day, provider ID, primary course ID and server receipt day. Require course fields only for course observations. Use separate unique indexes for first-seen by installation and course-open by installation/provider/course/day. This avoids nullable-key duplicate rows. Use conflict-safe inserts and acknowledge only after the batch commits. No installation master table, account join, new database service, SDK or reporting dashboard is needed.

Start with restricted aggregate queries for daily new reporting installations, distinct active installations and distinct installations per course. Count active IDs across courses directly. Never sum daily distinct counts to estimate monthly people. Use event day for reporting and receipt day for retention. Keep recent results provisional for delayed uploads. Suppress small groups and avoid geographic breakdowns. Propose deleting raw rows after 60 days with indexed, bounded scheduled cleanup. Review retention, backups, operational logs, children's participation, data residency and the sensitivity of religious study before collecting real usage. If course-level linkage is unacceptable, pilot app-level counts only.

## Better Auth Anonymous plugin evaluation — 1 January 2027

**Decision.** Keep the first pilot account-free. Reconsider the plugin only if guests need server-side state before establishing a durable credential. The [official plugin](https://better-auth.com/docs/plugins/anonymous) creates a server user with a generated email, an anonymous flag and a session. It needs connectivity for initial registration. Losing that session without another credential leaves no reliable way to reclaim the guest identity. An offline installation ID cannot restore it.

### Can the same registration ID survive?

The [passkey proposal](NovoApps-Passkey-Authentication-Implementation-Plan.md) uses the immutable Better Auth user ID. It is stable for the lifetime of one row. The plugin does **not** guarantee that every upgrade keeps that row. Inspection of the installed 1.7.12 and [published 1.7.32 plugin](https://unpkg.com/better-auth@1.7.32/dist/plugins/anonymous/index.mjs) found the following behavior.

| Transition | Identity consequence |
|---|---|
| A guest signs up or signs in and gets a session for another user | The hook exposes the guest and destination to `onLinkAccount`. The destination keeps its own ID. By default the plugin attempts to delete the old guest when the destination is different and non-anonymous. |
| Set `disableDeleteAnonymousUser` | Retains the old row. It does not redirect the new session to the guest ID, move data or merge users. |
| A supported flow actually returns the same user | Cleanup skips deletion. This guard alone supplies no in-place credential enrollment or guarantee that anonymous status was cleared. |
| An existing account verifies its email or receives a course grant | These changes can retain its existing ID. Verification, credential enrollment and authorization are separate decisions. |

NovoApps disables automatic sign-in after signup and verification. Its guarded registration uses a server call. The plugin hook looks for a new session cookie and session context, so registration or verification alone cannot be relied on to trigger transfer. A subsequent login on a shared browser could belong to someone else. Never automatically assign a guest's records to whoever signs in next.

**If the literal auth_user.id must survive**, defer creating that row until the first durable registration. Keep offline guest progress keyed by a local profile UUIDv7. Enroll additional credentials against the authenticated row only through tested same-user flows. If a server-issued auth ID is mandatory from the first anonymous visit, block adoption until an in-place upgrade is demonstrated. Signing into an existing account with a different ID cannot preserve both as the single auth ID.

**If a permanent learner number is needed from the first saved profile**, use a separate immutable NovoApps learner UUIDv7. Keep progress keyed to it, with a separately controlled association to the current auth user. Preserve that number across credential changes. Never use the analytics installation ID for this. A local UUID is a reference, never proof of ownership. On first import authenticate the destination, confirm the selected profile, reject conflicting claims and require proof of the original session for existing server records. Do not transfer grants, audit ownership or analytics. Keep the existing auth ID for account permissions. This extends the passkey proposal only for learner records.

### Maintenance and security

- The [Worker package](../services/api-worker/package.json) pins Better Auth and the Drizzle adapter to 1.7.12. The npm stable tags for [Better Auth](https://registry.npmjs.org/better-auth/latest) and [the adapter](https://registry.npmjs.org/@better-auth%2fdrizzle-adapter/latest) both returned 1.7.32. Anonymous ships with Better Auth. Review intervening releases and test a coordinated pin and lockfile update separately before adding authentication features.
- The npm advisory lookup for Better Auth, core and the adapter at both versions returned [GHSA-q747-mqgr-4gh7](https://github.com/advisories/GHSA-q747-mqgr-4gh7) for 1.7.12. It affects the phone-number plugin, absent here, and was patched in 1.7.16. No Anonymous-specific finding surfaced in that scoped check. Recheck [upstream advisories](https://github.com/better-auth/better-auth/security/advisories) and the full dependency tree before rollout. This was a source review, not a runtime security audit.
- The current raw auth allowlist exposes only email sign-in and sign-out. Adding Anonymous would need an explicit guarded route, origin checks, a mapped `isAnonymous` field and a reviewed D1 migration. Limit automated account creation, expire abandoned guests and exclude generated addresses from invitation matching, recovery and delivery. Explicitly deny guest sessions all verified-only operations. Do not open generic signup or return raw session tokens.
- Drizzle is configured with `transaction:false`. A callback and guest cleanup cannot be assumed atomic. Foreign keys such as `learner_event.actor` can prevent deletion. Before a pilot, prove retries are idempotent and no cleanup can destroy progress or leave reusable guest sessions after promotion.

**Acceptance test for a future pilot.** With disposable local D1 identities, capture the original user ID and learner ID separately. Test new signup, delayed verification, sign-in to an existing account, passkey enrollment versus passkey sign-in, lost cookies, shared-device switching, concurrent claims and interrupted transfer. Compare both IDs, session invalidation, anonymous flag, progress ownership and permissions after each step. Reject any same-ID claim if the asserted key changes. No real enrollment, migration or dependency update was performed for this evaluation.

## Later increments and decision points

1. **Optional local profiles.** Offer guest use without saving, then named slots using a local nickname or icon. Use independent stable IDs, a visible profile switch and deletion. Do not send names or link slots to analytics. Explain shared-device visibility. A profile picker provides no security boundary.
2. **Local progress.** Add an IndexedDB version upgrade for last position and explicit completion per profile, provider, primary course, module and canonical page. Keep edition-specific resume state separate. Reuse source links only where verified. Handle changed releases and removed pages without inventing completion. Keep group presentation from automatically completing individual work. Test transaction completion before updates.
3. **Feedback.** Start with voluntary fixed choices such as “Helpful” or “Audio problem” after a lesson. Use a separate submission contract and consent, with no installation or account link by default. Defer free text until moderation, personal data handling, deletion and offline submission rules are agreed.
4. **Verified accounts and optional sync.** Reuse the portal and Better Auth for people who want recovery or restricted material. Explicitly select and confirm one local profile before importing. Never retroactively attach usage history. Resolve duplicate progress, sign-out, account switching and deletion before enabling sync. Follow [offline encryption and recovery](04-OFFLINE-DATA-SYNC-ENCRYPTION.md) for sensitive payloads. Defer cloud sync until key recovery and residency are settled. Evaluate alternative verification with local partners only if protected access requires it.

## Validation and rollout

| Stage | Required evidence before advancing |
|---|---|
| Local baseline | Use disposable D1 and synthetic courses. Apply the new migration to a clean database and an existing 0005 fixture. Check uniqueness, duplicate retries after lost acknowledgments, expiry and cleanup. Confirm zero auth or grant rows created. |
| Worker and access tests | Exercise hosted path rewriting, preflight, wrong origin, cookies, oversized streams, unknown courses, throttling and disabled flags. Verify production signup stays closed, CMS writes stay protected, staging registration still requires email setup and private downloads still require verified access. |
| Browser and device | Use built assets because Vite development unregisters workers. Test first use online, repeat use offline, interrupted uploads, two tabs, update during save, language changes, storage denial/eviction, bad clocks, shared phones and opt-out. Compare payload size and startup on low-memory Android over weak connectivity. Verify no analytics traffic before consent. |
| Staging | Follow [staging instructions](21-STAGING-LEARNER-ACCESS.md). Keep isolated bindings and the private shell. Exercise ingestion with synthetic observations and a disposable fixture harness. Never deploy the public learner bundle there. Recheck renewal, revocation, sign-out and cross-account cleanup. |
| Limited public pilot | Obtain separate production approval. Back up the target, verify binding and migrations, deploy the disabled endpoint first, then the optional client. Enable for a small consenting pilot. Compare scripted expected counts with aggregates, monitor errors, D1 volume, bandwidth and deletion. Validate wording and usability with local facilitators before expansion. |

Run root checks `npm.cmd run check:cms`, `npm.cmd run test:cms`, `npm.cmd run test:storage-safety`, `npm.cmd run test:delivery`, `npm.cmd run build:cms` and `npm.cmd run build:staging`. In `newvines-learning` run `node --test tests/*.test.mjs` and `npm.cmd run build`. Extend the existing tests for the new behavior. The [staging browser smoke test](../tooling/test-staging-learner.mjs) intercepts library responses, so also exercise the real staging Worker with disposable identities before release.

**Stop or roll back** if learning waits on telemetry, private access changes, identifiers appear in reports or limits fail. Disable ingestion and client collection independently. Have cached clients recognize a disabled response, stop retrying and discard obsolete queued data. Offline clients cannot learn of a remote stop immediately. Retain the additive schema during rollback, finish scheduled deletion and preserve all course files and learner progress.

**First milestone complete** when a guest can decline and study offline with zero tracking, a consenting guest can open a course repeatedly offline and later produce exactly one first-seen and one course observation for that day, and neither path creates an account or obtains private access.
