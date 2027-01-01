# Staging learner access

December 29, 2026

## Environments

| Service | Staging host | Worker |
| --- | --- | --- |
| Account and access | app-test.novoapps.org | novoapps-platform-staging |
| Courses | courses-test.novoapps.org | novoapps-courses-staging |
| Content Studio and preview | cms-test.novoapps.org | novoapps-cms-staging |
| API | api-test.novoapps.org | novoapps-api-staging |

The staging API uses access-control-staging, course-content-staging,
novoapps-drafts-staging and novoapps-content-staging. Keep both R2 buckets
private. Staging uses distinct Worker Secrets. Protect and separately back up
the ignored staging recovery file under services/api-worker/.wrangler.
The staging snapshot predates recent production edits. Do not refresh it
from production as part of normal releases.

## First use

1. Sign in as the existing staging owner at the staging account portal. Configure
   Email Settings & Delivery with a dedicated staging sender. Verify the owner's
   email. Hosted verification has no local preview bypass. Registration stays
   closed until external email delivery is configured.
2. A learner can register, verify their email, sign in, and request a course.
   The Super Admin can approve requests or invite a specific email address
   under Learner Access. Share the staging account URL separately. Invitations
   appear in the matching verified account and require acceptance within seven
   days. No invitation mail is sent by the learner workflow.
3. Choose Open Learning Center, download the bilingual package, then open it.
   Use a personal device. Sign out from the account portal while online to
   clear downloads in that browser. On other devices a client must reconnect
   to observe revocation or reach its offline deadline.
4. The portal shows enrollments and the latest 100 events across courses.
   Download events record starts, not completed transfers or time studying.

## Access boundary

A stable learner course ID identifies one provider and primary course. Access
covers the editions in that package. Approval is the default. Invitation Only
disables new requests. All Verified Accounts permits any verified user unless
revoked. Existing explicit approvals remain when policies change. Only the
Super Admin manages these policies. Learner access never grants CMS rights.
Authentication and verified email are required for every new download.
Offline access defaults to 90 days, configurable from 1 to 365. Revalidation
renews matching releases. Offline expiry uses the device clock and browser
cache. It cannot prevent copying files or erase an offline device remotely.

## Build and verification

Run npm.cmd run check:cms, npm.cmd run test:cms, npm.cmd run test:storage-safety,
then npm.cmd run build:staging from the root. Run the independent learner
build and node --test tests/*.test.mjs in newvines-learning as well.
Staging outputs are in each app's ignored .wrangler/staging directory.
Use only the three wrangler.staging.jsonc files for staging web deployments.
The Worker uses services/api-worker/wrangler.jsonc with --env staging.
Verify all resource bindings before applying migrations. The new control
migration is 0005_learner_access.sql. The normal learner build still bundles
public curriculum and must never be substituted for the staged shell.

The staging build creates an ignored package and install.sql in
services/api-worker/.wrangler/learner-release. It pins the existing approved
English and Spanish Foundations Module 1 editions. For a reviewed release,
upload the digest-named JSON to the learner/ prefix of the private staging
release bucket, verify its SHA-256 by reading it back, then apply install.sql
only to the staging control database. This preserves the existing policy.
CMS publication does not automatically promote material into learner downloads.
The staging preview omits public legacy media folders. Legacy references may
need an authenticated media migration before authoring tests.

For the browser smoke test install playwright-core@1.56.1 with npm.cmd install
--prefix services/api-worker/.wrangler/browser-check --ignore-scripts, then
run node tooling/test-staging-learner.mjs with Edge installed. The disposable
browser uses the hosted staging shell with intercepted library and download
responses and the verified local package. No live identity is created.
Test real verification, account switching, offline renewal and low-memory
Android devices before production. Remove existing public distribution paths
in a separately approved rollout. No staging operation makes production private.
