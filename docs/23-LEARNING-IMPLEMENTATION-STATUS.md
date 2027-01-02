# Learning implementation status

Use [the account-free learning plan](22-EMAIL-OPTIONAL-LEARNING-AND-USAGE.md) for steps 2–4 and [the passkey plan](NovoApps-Passkey-Authentication-Implementation-Plan.md) before passkey work. Keep a learner's permanent profile UUID separate from installation analytics and authentication IDs.

## Delivery checklist

- [x] 1. Upgrade Better Auth and its Drizzle adapter locally and test the existing account flows.
- [x] 2. Implement and test optional account-free counts locally. Collection is disabled in normal builds. See the [pilot instructions](24-LOCAL-USAGE-PILOT.md).
- [x] 3. Add optional local profiles with immutable learner IDs and shared-device controls.
- [x] 4. Save offline progress in IndexedDB per profile, with safe updates and release changes.
- [ ] 5. Pilot passkeys in isolation. Preserve existing verified email flows and keep email optional for public learning.
- [ ] 6. Confirm ownership and explicitly link a selected profile while retaining its learner ID.

## Step 1 checkpoint — 1 January 2027

Branch `learning/step-1-auth-upgrade` began at `c1e3113`. Changed `services/api-worker/package.json` and root `package-lock.json`. Both direct auth pins moved from 1.7.12 to 1.7.32. Drizzle ORM remains 0.45.4. No schema migration, new authentication method, production setting or deployment.

| Check | Result |
|---|---|
| npm view and npm ls for the API workspace | Stable pins confirmed. Core resolves to 1.7.32. |
| npm.cmd run test:cms | 80 content and Worker tests plus one media test passed. No skipped tests. |
| npm.cmd run build:cms | Type checks and three application builds passed. |
| wrangler.cmd deploy --dry-run --env staging from services/api-worker | Bundle succeeded locally. No upload. |
| npm.cmd audit --workspace @novoapps/api-worker --omit=dev | No high or critical findings. Moderate findings for Hono and semver. Both packages already had these versions in the baseline lockfile. The semver path was absent from the workspace runtime npm ls output. Verify reachability separately. |

No real email, device enrollment or remote session validation was performed. Before release test existing sessions, sign-in, verification, recovery, invitation acceptance and revocation on disposable staging accounts. Recheck advisories before deployment. For a local rollback restore the two dependency files from the baseline in a clean checkout and run npm.cmd ci. Reassess advisories before using the older version anywhere hosted.

## Step 2 checkpoint

The Worker uses Hono 4.13.28 following the [middleware advisory](https://github.com/honojs/hono/security/advisories/GHSA-h7mg-cq63-vhpq). The API runtime audit now reports one moderate semver finding. The account-free client, Worker, SQL migration, tests, controls and rollback are documented in [the pilot instructions](24-LOCAL-USAGE-PILOT.md).

## Step 3 checkpoint

The public learner App and ProfilePicker offer English and Spanish nickname controls beside the language selector. Each launch starts as Guest. Opening the picker accesses the local IndexedDB database `novoapps-learning`, version 1, store `profiles`. Each row contains an immutable UUIDv7 and a nickname. Selection lives in App memory across lesson and edition changes. Renaming preserves the ID. Confirmed deletion removes the record. Recreating a nickname generates a new ID. Pending writes participate in the update manager's save callbacks.

There is no account protection or backup. Everyone using that browser can manage its profiles. Clearing site data or losing the device can lose the IDs. No profile data goes to reporting, D1 or the private library. The picker does not save lesson progress.

Run `node --test tests/*.test.mjs` and `npm.cmd run build` in newvines-learning. From the root run `node tooling/test-local-profiles.mjs` with the existing Edge setup and `npm.cmd run build:staging`. All 37 learner tests passed. The offline Edge test checked two profiles, renaming, switching languages, reload, deletion, blocked storage and absence of POSTs. Both builds passed. The staging JavaScript excludes the picker. Physical Android testing remains outstanding.

Rollback by reverting the Step 3 app changes and rebuilding. Leave existing local profile records intact.

## Step 4 checkpoint

The public learner starts as Guest. Select a profile to resume its last page, section and mode for the current edition. Use **Mark complete** on any page and tap **Completed** to undo it. The count shows completed pages out of the current module total. English and Spanish Foundations editions share matching page IDs. Each edition keeps its own position. Group questions and presentation pause personal tracking. The profile picker is a convenience for shared browsers. Anyone with access to that browser can see and change saved progress.

In the learner source, App, ProfilePicker, CourseViewer and styles handle selection, progress feedback and the English and Spanish controls. The shared LessonPlayer reports individual positions through an optional callback. It performs no storage operations. The profiles, progress and progressStore modules upgrade novoapps-learning to IndexedDB v2, retain existing UUIDs and key records by profile, provider, course and module. A release change resets section state while retaining matching page IDs. Removed pages do not count. No answers, audio, account details or reporting IDs are stored. Pending writes register with the update manager. Deleting a profile removes its progress in the same transaction. No D1 migration or cloud upload is involved.

Local validation passed with 40 tests from `node --test tests/*.test.mjs` and `npm.cmd run build` in newvines-learning. Root checks passed with `node tooling/test-local-profiles.mjs`, `npm.cmd run build:cms` and `npm.cmd run build:staging`. Offline Edge covered a v1 fixture, two profiles, section resume, reversible completion, group pause, edition switching, guest reload, deletion, a stale tab and unavailable storage. Physical Android devices and real app updates during active study remain unverified.

For rollback disable the progress controls and writes while keeping the v2 database opener and deletion handling. An older client explicitly requesting v1 cannot reopen an upgraded database. Never clear site data as a rollback. Next is passkey Phase 0 discovery and design under step 5, ahead of a separate proof of concept.

## Passkey checklist

These gates are separate from the six learning steps. Passkey dependencies are isolated in the [local pilot](../experiments/passkey-pilot/README.md).

- [x] Phase 0. Reviewed repository and approved the localhost-only synthetic pilot on 1 January 2027.
- [x] Phase 1. Verified the isolated local Worker and D1 proof of concept.
- [x] Phase 2. Local no-email onboarding tested with synthetic accounts and a successful manual walkthrough.
- [ ] Phase 3. Review and test recovery and credential management.
  - [x] 3A local implementation and automated tests. See the [safeguarding plan](25-PASSKEY-RECOVERY-PROPOSAL.md).
  - [ ] 3A physical testing with independent authenticators and a second device.
  - [ ] 3B handwritten fallback review, 3C optional email review and 3D trusted-person research. No recovery option enabled.
- [ ] Phase 4. Approve offline protection and sync design before integration and testing.
- [ ] Phase 5. Complete independent review, remediation and production release checks.

### Phase 1 local evidence — 1 January 2027

On `learning/step-5-passkeys`, the independent pilot uses Better Auth and its passkey plugin 1.7.32 with native local D1. The existing API retains its Drizzle adapter. The localhost RP uses port 8795 for the UI and API. Only the local inbox receives codes for two synthetic identities. Local OTP access remains available during the pilot. Registration requires a session. Both ceremonies require user verification. The pilot has no connection to the learner IndexedDB stores.

The install audit reported zero findings after pinning Vite 8.4.6, Wrangler 4.177.0 and overriding the emulator's ws dependency to 8.23.4. Build, two local migrations and the Edge virtual authenticator tests passed. Both users enrolled, signed out, signed in without usernames and read their own records. Tests checked signed-out denial, blocked signup and credential listing, address restrictions and HTTP 429. The local limiter uses one fixed loopback bucket.

The user reported success following the manual Windows Hello walkthrough. Browser and OS versions and the verification method were not recorded. Six configuration tests passed, including missing bindings, incorrect origin and RP ID. Edge virtual authenticator tests confirmed server rejection of registration and authentication without user verification. Sessions survived reload and lost access after logout, fixture expiry or deletion. The protected response carried no-store.

This completes the local proof of concept. Android, hosted IP handling, HTTPS cookies and distributed limits remain unverified. The broader challenge concurrency, recovery and release checks remain future work. Any remote pilot needs separate approval. See the pilot README for commands and rollback.

### Phase 2 local pilot

The pilot adds a separate new-account path and migration 0003. Before and after migration the two existing users, three passkeys and two practice records matched. Database integrity and foreign-key checks passed. The user reported success after the manual no-email walkthrough. The device, browser and specific steps completed were not separately recorded.

Synthetic Edge tests covered the original two users and two new users sharing a nickname with distinct practice records. Seven local checks passed, including single-use state, mismatched handles and expiry. Aggregate test counts demonstrate instrumentation only. Actual adoption, mobile behavior and distributed concurrency remain unverified. No changes to hosted identity, recovery, Learning or profile linking.

### Phase 3A local pilot

An isolated copy used ports 8895 and 8896 and a fresh D1 database. Type checking, Vite build, eight checks and four synthetic Edge account flows passed. Tests covered listing and renaming, a second virtual authenticator, removal verified by the retained key, sign-in after removal, revoking a second session, interrupted connectivity and 360-pixel English and Spanish layouts. SQLite checked both orderings of competing removals. Distributed concurrency and provider synchronization remain unverified. See the pilot README for manual checks.

### Resume here — 1 January 2027

Migration 0004 was applied locally. All three accounts, four passkeys and three practice records matched before and after migration. Windows Hello verified access to Manage Passkeys and a rename succeeded. During Add Passkey the existing credential was verified. Windows offered a save prompt and then a destination chooser. The pilot had no confirmed second registration for that account. Phone registration remains unresolved. Different Wi-Fi networks were reported, but the cause is unknown.

1. On branch `learning/step-5-passkeys`, open two terminals in `experiments/passkey-pilot`. Run `npm.cmd run inbox` first, then `npm.cmd run dev` in the other. Open http://localhost:8795 and sign in with the existing test passkey.
2. Check Manage Passkeys before retrying. Keep the working key. With both devices online, Bluetooth enabled and the phone nearby, start a fresh Add Passkey attempt. Choose the phone as the save destination. Record the phone OS, browser, exact stage and sanitized error, without capturing QR codes or credentials.
3. Confirm success in the pilot list and by signing back into the same practice record using the second key. Check revocation across sessions. Improve feedback distinguishing authorization from completed registration. Physical validation remains open. No hosted pilot or Phase 3B recovery implementation has been approved.
