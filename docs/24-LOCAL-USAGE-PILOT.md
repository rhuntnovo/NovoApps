# Optional usage counts — local pilot

Both sides are disabled by default. No accounts, private downloads, production settings or existing databases need to change to run the tests. Reporting is pseudonymous. Anyone can fabricate browser events. A shared phone can represent several people, and clearing data, switching browsers or opting back in generates a new ID. Never use these counts for permissions, billing or attendance.

## What changed

- [App](../newvines-learning/src/App.tsx), [controls](../newvines-learning/src/UsageSettings.tsx), [styles](../newvines-learning/src/styles.css) and [queue](../newvines-learning/src/usage.ts) support the public FGMM catalog only. Open the menu beside the language selector and check **Share usage counts**. English and Spanish use one provider/course mapping. The private library and CMS do not participate.
- The first foreground display after opt-in records participation and one course opening per UTC day. A single IndexedDB record holds a random UUID, last day, pending observations and retry state. One supported course limits the queue to at most 31 daily records and one first-seen record. The next foreground use drops observations older than 30 days. There is no background timer while closed.
- [Worker dispatch](../services/api-worker/src/index.ts) handles the exact usage path after environment checks and before account and email middleware. [Validation](../services/api-worker/src/usage.ts) permits up to 20 events and 8192 bytes, with 12 requests per source and 120 globally per minute. The existing limiter temporarily stores keyed request hashes separately. No login cookie or raw network address is stored in the usage table.
- [Migration 0006](../database/control/migrations/0006_learning_usage.sql) and [schema](../database/control/schema.ts) add only learning_usage and indexes. Unique indexes handle retries. A 204 acknowledges the entire batch. Triggers include foreground display, visibility and reconnect. Backoff is checked on the next trigger. Rejected batches split before dropping a single bad record. Course use never waits for delivery.

## Reproduce locally

Run from the root with the existing ignored Playwright installation described in [staging instructions](21-STAGING-LEARNER-ACCESS.md) and Edge. The browser test intercepts uploads and uses a fresh browser context. The Worker test independently applies migrations to in-memory SQLite and exercises hosted routing with synthetic records.

~~~powershell
npm.cmd run check:cms
npm.cmd run test:cms
npm.cmd run test:storage-safety
npm.cmd run build:staging
Push-Location newvines-learning
node --test tests/*.test.mjs
$env:VITE_USAGE_ORIGIN = 'http://127.0.0.1:8787'
try { npm.cmd run build } finally { Remove-Item Env:VITE_USAGE_ORIGIN }
Pop-Location
node tooling/test-local-usage.mjs
npm.cmd run build --prefix newvines-learning
~~~

The final command restores the normal build. Use a clean terminal without other Vite overrides. For a separate loopback integration exercise use disposable auth-mode D1 with migrations through 0006, the existing test secret setup, USAGE_ORIGIN set to the exact preview origin, and USAGE_ENABLED and USAGE_RETENTION set to the string true. Route local requests to /api/v1/learning/usage. Do not use daily authoring state.

## Aggregate reporting

Run these read-only queries against authorized control D1. Keep results restricted. Suppress small groups before sharing. The example threshold of five is illustrative. Dates are UTC and recent totals may change for 30 days.

~~~sql
SELECT event_day, count(*) AS new_reporting_installations
FROM learning_usage WHERE kind='first_seen'
GROUP BY event_day HAVING count(*) >= 5 ORDER BY event_day DESC;

SELECT event_day, count(DISTINCT installation_id) AS active_installations
FROM learning_usage WHERE kind='course_open'
GROUP BY event_day HAVING count(DISTINCT installation_id) >= 5 ORDER BY event_day DESC;

SELECT event_day, provider_id, course_id, count(*) AS course_installations
FROM learning_usage WHERE kind='course_open'
GROUP BY event_day, provider_id, course_id HAVING count(*) >= 5 ORDER BY event_day DESC;
~~~

## Release gates and rollback

No hosted collection is approved. Before any public pilot review religious-study privacy, shared-device wording, retention in logs and backups, and capacity. Verify a scheduled trigger and monitor cleanup throughput before enabling ingestion. Expiry deletes up to 1000 rows per invocation aged 60 UTC days from receipt. Local development needs manual scheduled-event testing. Setting a flag does not provision a trigger. Do not deploy the public bundle to staging.

After separate production approval the public build would use VITE_USAGE_ORIGIN=https://api.novoapps.org and the Worker would use USAGE_ORIGIN=https://courses.novoapps.org. Hosted requests use /platform/v1/learning/usage. Keep LEARNER_ORIGIN and registration unchanged. Apply 0006 only to the reviewed, backed-up target. Verify cleanup independently before enabling USAGE_ENABLED.

To stop collection set USAGE_ENABLED to false while keeping the origin, USAGE_RETENTION and cleanup schedule active. The next permitted POST returns 410 and clears reporting state. Offline or idle devices cannot receive this signal immediately. Ship the normal build without VITE_USAGE_ORIGIN. Leave the additive table in place for expiry. Never reset control D1.

## Local evidence

82 CMS/Worker/media tests, 34 learner tests and three storage safety tests passed. The Edge smoke test passed with a 360-pixel viewport, offline opt-in, cached reload, reconnect, acknowledgement and opt-out. Checked an upgrade with a populated 0005 SQLite fixture, TypeScript, staging build, normal and enabled learner builds and staging Worker dry run. The ordinary public and staging bundles omit the queue code. Real Android hardware, live API delivery, production scheduling and remote migrations remain untested.
