# NovoApps — Passkey Authentication Implementation Plan

**Target:** Codex in Visual Studio Code  
**Stack:** Preact or React, Vite, TypeScript, PWA, Cloudflare Workers, Cloudflare D1 (SQLite)  
**Recommended library:** Better Auth with the official passkey plugin  
**Revision:** 1.0 | January 1, 2027  
**Status:** Proposed implementation specification, not a completed or security-certified implementation

---

## 1. Purpose and scope

Build a low-cost, passwordless identity system for NovoApps that can be implemented incrementally by the owner with Codex in VS Code. Prioritize compatibility with inexpensive Android phones, limited connectivity, users without personal email addresses or phone numbers, and future reuse across personal finance, small-business management, and learning applications.

The first deliverable is an isolated proof of concept using **synthetic data only**. Do not enable cloud synchronization of real financial records or broadly enroll users until the production security gates in Section 12 are met.

### Objectives

- Register and sign in with passkeys using the phone or computer's existing security capabilities (fingerprint, facial recognition, PIN, or supported security key).
- Avoid building WebAuthn cryptography, session issuance, or credential verification from scratch.
- Keep authentication infrastructure in Cloudflare Workers and D1; avoid a required third-party authentication subscription or per-login SMS cost.
- Use the existing Preact/React, Vite and TypeScript workflow.
- Eventually support onboarding without requiring a personal email address, telephone number, Google account or Microsoft account.
- Design for an offline-first PWA, without confusing offline local access with online identity authentication.
- Preserve the stable user ID across devices, recovery and application upgrades.
- Collect privacy-conscious activation and usage statistics to validate demand.

### Non-goals for the first proof of concept

- Implementing proprietary cryptography, custom WebAuthn challenge verification, or a custom JWT/session system.
- Production-grade financial data synchronization or encryption.
- WhatsApp OTP, trusted-friend QR recovery, social sign-in, multi-application SSO, or custom offline unlocking.
- Rewriting the current PWA, routing framework, database format, or existing offline functionality.
- Requiring a native mobile app, an installed desktop server, or a separate Node.js server.

## 2. Instructions for Codex

Place this document in the project, preferably under `docs/architecture/`, and reference it in each implementation request. Start with the following prompt:

> Read this entire implementation plan. Inspect the current repository, package.json, lockfile, TypeScript configuration, Wrangler configuration, build/deployment workflow, service worker, routing and local data storage. Do not change anything yet. Identify the safest minimal changes needed for Phase 0 and Phase 1. Verify the current stable Better Auth and passkey versions, known security advisories, and supported Cloudflare D1 setup against the official documentation. Return the proposed file changes, dependency choices, database migration approach, deployment prerequisites and test plan. Ask before altering any current authentication, production configuration, existing database, or deploying anything. Work on one approved phase at a time.

### Rules for all phases

1. Read any repository-level AGENTS.md and follow existing coding conventions. Inspect the actual code instead of assuming paths or package versions.
2. Keep work isolated in a Git branch or separate test repository. Preserve working application functionality. Avoid unnecessary production dependencies.
3. Prefer the official Better Auth interfaces and native D1 support. Do not introduce an unofficial adapter just to make a tutorial work.
4. Use mutually compatible, patched **stable** releases, pin package versions, and commit the lockfile. Do not install prerelease, beta or obsolete versions without explicit approval.
5. Verify all API names and option shapes against the version actually installed, including server-side enforcement of user verification. Do not silently weaken security if a setting is unsupported.
6. Do not invent missing configuration values. Fail closed when a secret, origin, database binding, or reliable security control is absent.
7. Never put secrets in client-side code, VITE_* variables, browser storage, commits, screenshots or log output. Use Wrangler secrets and local ignored secret files.
8. Use parameterized database queries and server-derived user IDs. Never trust an account ID, ownership assertion, or role supplied by the PWA.
9. Produce reversible changes and reviewable migrations. Never automatically reset, delete, replace, or migrate a production database.
10. At the end of each phase, report the files changed, commands run, tests and results, remaining risks or unverified assumptions, rollback steps and the exact next phase. Update an implementation checklist in the repository.
11. Stop for approval before the next phase, creating paid resources, deploying remotely, enabling new authentication/recovery methods or introducing sensitive data.

## 3. Technology decision

| Component | Recommendation | Rationale |
| --- | --- | --- |
| Frontend | Existing Preact or React + Vite + TypeScript | Preserve the PWA and use existing component patterns. |
| Authentication framework | `better-auth` | MIT-licensed TypeScript framework with user, session, database and security features. |
| Passkey plugin | `@better-auth/passkey` | Official passkey registration, sign-in and credential-management functionality. Internally uses SimpleWebAuthn. |
| Frontend SDK | `better-auth/client` and `@better-auth/passkey/client` | Framework-independent client is appropriate for Preact without adding React. Existing React apps may use the React client. |
| Backend | Cloudflare Worker | Standard Fetch Request/Response API. No separate traditional application server required. |
| Identity database | Cloudflare D1, separate logical database | Native Better Auth D1 support introduced in v1.5. Use the Worker D1 binding directly where supported. |
| Routing | Existing Worker routing or minimal Fetch router | Hono is optional if already used or justified; do not introduce it merely for auth. |
| Test tooling | Existing unit framework; Playwright or equivalent for browser tests | Verify actual Worker and WebAuthn behavior as well as unit logic. |
| Local data | Existing IndexedDB or SQLite design | Authentication does not require switching the user's local persistence technology. |

### Alternatives considered

- **SimpleWebAuthn:** excellent lower-level TypeScript libraries, but direct use would require additional user management, session management, persistence and endpoint development. Use Better Auth rather than assembling these independently.
- **Hanko Passkey API:** open-source, FIDO2-certified passkey server with self-hosted Go or managed hosting; less aligned with a Workers/D1-only architecture.

At the time of this plan, Better Auth's release listing showed the stable v1.7.32 release in late December 2026. This is a research reference, **not a recommended permanent version pin**. The implementation must check for newer patched stable versions, compatible plugin versions and current advisories. Popularity and frequent patches are encouraging but are not proof of an application's security.

## 4. Target architecture

```text
Phone / computer
  Operating system / credential provider
      Private passkey material, local user verification
                ^
                | Browser WebAuthn API
                v
  NovoApps PWA (Vite / Preact / TypeScript)
      Better Auth client, registration, sign-in, settings
      Existing application shell and local data store
                |
                | HTTPS, same-origin session cookies
                v
  Cloudflare Worker
      /api/auth/*  -> Better Auth handler and passkey plugin
      /api/me      -> Validated session and minimal profile
      /api/*       -> Application routes with ownership checks
      Static files -> PWA assets and client-side routing
                |
                +--> AUTH_DB (D1)
                |    Accounts, public credentials, sessions, verification
                |
                +--> APP_DB (D1; future or existing binding)
                     Application records, membership/ownership,
                     and synchronized data when separately approved
```

The D1 authentication database stores public credential information, not user biometrics or private passkey material. A synced passkey may be managed and synchronized by the user's credential provider; a device-bound passkey may stay on the original device. NovoApps should never collect or directly store either private keys or fingerprint/face templates.

### Domain and routing decisions

- For the proof of concept, use localhost or a dedicated HTTPS development/staging origin, with a dedicated RP ID (WebAuthn relying party identifier).
- Before any real enrollment, choose and configure a permanent production hostname, for example `app.novoapps.org` **if actually owned and approved**. This is only a suggested hostname, not an instruction to deploy or a confirmed domain configuration.
- Serve the frontend and `/api/auth/*` from the same origin in the first implementation. If the current setup uses separate Workers, route same-origin auth requests through a supported service-binding or routing approach.
- Set the Better Auth base URL, exact trusted origin(s), and RP ID explicitly. Prefer the narrowest RP ID that serves the approved design. Do not use unvalidated Host or Origin headers, wildcard origins, or indiscriminately share cookie scope across applications.
- Keep staging and production in separate environments, with separate secrets, databases and credentials. Passkeys registered for one RP ID may not work for another. Changing domains after rollout can create an account migration problem.
- Where using Workers Static Assets, configure the API route(s) to invoke the Worker before the SPA asset fallback. Inspect the current Wrangler/Vite setup first; use the documented `run_worker_first` configuration if applicable. Unknown API routes must return an API error, not the PWA's index.html.

## 5. Database and identity design

Create a dedicated identity database, with an example binding name `AUTH_DB`. Do not let the browser connect directly to D1. Use a separate local/staging database initially.

### Framework-owned tables

Use the schema generated or documented by the exact installed Better Auth version and enabled plugins. The following table names are conceptual; naming and columns must be verified.

| Table | Purpose |
| --- | --- |
| user | Stable user ID, username/display information, timestamps and any required framework fields. |
| session | Active session records, expiry and revocation metadata. |
| account | Framework-managed linked authentication accounts where applicable. |
| verification | Framework-managed transient verification/challenge state where applicable. |
| passkey | User ID, credential ID, public key, counter, name, device or backup metadata and timestamps. |

Do not weaken framework uniqueness, foreign-key or expiry constraints. Credential counters and synchronized passkeys must be handled according to WebAuthn semantics by the framework; do not invent your own monotonic-counter policy.

### NovoApps-owned data

- Use the immutable Better Auth user ID as the identity key.
- Store preferences such as language and country (when voluntarily supplied), and application-specific profile/membership references in separate application tables.
- Enforce ownership using the authenticated server session. When queries span account or workspace boundaries, validate the membership/permissions before each operation.
- Do not use email, display name, a device ID, IP address or phone number as the fundamental account key.
- For passkey-only accounts, check the installed version's required user fields. If it requires an internal email-shaped identifier, use a unique non-deliverable internal identifier under a reserved domain, mark it unverified, never send messages to it, and disable email authentication and linking paths that could treat it as a real address. Confirm the approach is supported before enabling it; do not invent verified emails.
- Store only necessary identity data. Define retention, deletion and backup policies separately for auth and app records.

### Migrations

1. Generate or inspect migration SQL for the exact packages and plugins enabled.
2. Review indexes, constraints, required fields, expiry and schema versioning.
3. Save forward-only migrations in the repository. Use the supported Better Auth D1 migration approach or reviewed SQL in the existing Wrangler migration workflow.
4. Apply locally, test against a clean database, and test upgrades from the last saved staging schema.
5. Do not run schema creation on every public request or expose a public migration endpoint.
6. Apply reviewed migrations to staging only after explicit approval; back up and verify recovery on staging before touching production.

## 6. Illustrative integration code

The snippets are starting patterns, **not a complete deployable application**. Confirm the exact installed version, TypeScript types, current routing and security defaults before using. Add error handling, rate limiting, validation, migration scripts and tests described below.

### Worker-side authentication factory

```ts
import { betterAuth } from "better-auth";
import { passkey } from "@better-auth/passkey";

// Example: integrate with the project's generated Worker environment types.
type AuthEnv = {
  AUTH_DB: D1Database;
  BETTER_AUTH_SECRET: string;  // Worker secret
  BETTER_AUTH_URL: string;    // exact HTTPS origin in staging/production
  PASSKEY_RP_ID: string;      // hostname, no scheme or path
};

export function createAuth(env: AuthEnv) {
  if (!env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL ||
      !env.PASSKEY_RP_ID || !env.AUTH_DB) {
    throw new Error("Authentication configuration is incomplete");
  }

  return betterAuth({
    database: env.AUTH_DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: [env.BETTER_AUTH_URL],
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"],
      },
    },
    plugins: [
      passkey({
        rpID: env.PASSKEY_RP_ID,
        rpName: "NovoApps",
        origin: env.BETTER_AUTH_URL,
        authenticatorSelection: {
          userVerification: "required",
          residentKey: "required",
        },
      }),
    ],
  });
}
```

Verify these option shapes against the installed version. The security requirement is server-side rejection of passkeys that lack user verification in both registration and authentication, regardless of the UI. Ensure discoverable credentials support username-less sign-in; test compatibility rather than silently relaxing this setting. For Phase 1, registration stays session-required. Establish the initial genuine test session using the pre-enrollment approach in Section 7; the snippet intentionally does not enable email/password or public pre-auth enrollment.

Configure Wrangler's D1 binding and Node.js compatibility according to the official Cloudflare guide and existing compatibility date. Set a high-entropy secret using Wrangler (e.g., `npx wrangler secret put BETTER_AUTH_SECRET` for the intended approved environment); use a separate ignored local secret in development. Never run a remote command without confirmation.

Route only `/api/auth` and `/api/auth/*` to the framework handler, using the existing router. For protected API routes use the framework's server-side session API, such as `auth.api.getSession({ headers: request.headers })`, if supported by the pinned version. Return 401 when authentication is missing/invalid, and deny access if authorization fails. Restrict passkey-management and other sensitive routes per the enrollment and recovery requirements; review the framework's exposed routes instead of assuming frontend controls enforce them.

### Framework-independent client

```ts
import { createAuthClient } from "better-auth/client";
import { passkeyClient } from "@better-auth/passkey/client";

export const authClient = createAuthClient({
  plugins: [passkeyClient()],
});
```

Expose this client via a thin Preact/React integration layer following existing application conventions. Keep auth state in a single service or provider.

Example UI actions (using the approved enrollment session):

```ts
const registered = await authClient.passkey.addPasskey({
  name: "My phone",
});
if (registered.error) {
  // Map to a localized user-facing error; do not log credential payloads.
}

const login = await authClient.signIn.passkey();
if (login.error) {
  // Distinguish cancellation, network failure and unavailable credential
  // where the framework provides reliable error information.
}
```

Prefer a same-origin HTTP-only session cookie instead of copying session tokens into localStorage or IndexedDB. Verify cookie Secure, HttpOnly, SameSite, expiry and domain/path behavior in actual staging requests. Preserve Set-Cookie headers when proxying. Do not use cookie caching that undermines prompt revocation for sensitive operations.

### Suggested repository layout (adapt to existing project)

```text
docs/
  architecture/
    NovoApps-Passkey-Authentication-Implementation-Plan.md
  authentication-implementation-status.md
src/
  auth/
    auth-client.ts
    auth-service.ts
    AuthProvider.tsx        # only if consistent with existing patterns
  screens/
    Register.tsx
    SignIn.tsx
    AccountSecurity.tsx
worker/
  auth.ts
  index.ts
  middleware/
    require-auth.ts
migrations/
  auth/
    0001_initial_auth.sql
tests/
  auth/
    unit/
    integration/
    e2e/
wrangler.jsonc             # or existing wrangler.toml
```

Do not create duplicative directory structures if the repository already has equivalents. A separate test project is recommended for the proof of concept.

## 7. Phase 0 and Phase 1 — discovery and isolated proof of concept

### Phase 0: inventory and design

**Tasks**

- [ ] Inspect the repository and document its stack, packages, deployment, service worker and current storage.
- [ ] Identify any existing authentication or account identifiers. Do not modify them.
- [ ] Confirm the current compatible and patched package versions, license, runtime constraints and APIs from official docs and security advisories.
- [ ] Establish a test-only origin, RP ID, database name, secret storage, repository/branch and explicit deployment boundary.
- [ ] Document the enrollment mechanism for test accounts and recovery assumptions before implementing.

**Acceptance:** user approves minimal implementation plan and isolated environment; no production changes made.

### Phase 1: working passkey test application

**Tasks**

- [ ] Create a minimal Vite/Preact or existing React test shell and Worker.
- [ ] Install the pinned Better Auth packages and generate Worker environment types.
- [ ] Create the local D1 identity database; apply and verify the initial migration.
- [ ] Wire the route and test that the Worker calls the authentic Better Auth handler.
- [ ] Establish controlled initial account enrollment. Use an approved, temporary test-only authentication method supported by Better Auth (for example, invitation to a verified test email account via an existing approved provider or a test-only local mail sink). Limit it to authorized test users and keep it out of production. Never forge a session cookie or seed raw session tokens. Do not let an unauthenticated request select an existing user's ID.
- [ ] After initial authentication, register a passkey using the library. Sign out; sign in with the passkey without typing a username or password.
- [ ] Confirm server-side session validation via a minimal `/api/me` or protected synthetic-data endpoint.
- [ ] Implement sign-out, clear in-memory auth state, and show friendly errors.
- [ ] Enable server-side user verification and rate limits; verify the Cloudflare client IP and rate-limit behavior.
- [ ] Verify two test users cannot view or modify one another's protected synthetic data or credentials.
- [ ] Run unit/integration/browser tests and document physical-device test results.

**Acceptance:** a clean installation can register an authorized test user, enroll a passkey, sign out, authenticate again, and access a protected test endpoint. The entire test flow uses a local database or separately approved staging resources, with no real financial records.

**Suggested Codex instruction:**  
"Implement Phase 1 only in the approved isolated project. Use the exact stable libraries and official D1 binding. Demonstrate the happy path and negative tests. Stop before any remote deployment or Phase 2."

## 8. Phase 2 — passwordless onboarding and controlled pilot

Goal: allow a user without email or an existing login to create a new identity securely on a supported device, without depending on WhatsApp or SMS.

### User experience

1. Select language and enter a display name (use minimal information).
2. Tap **Create account and secure it**.
3. Show a clear explanation of the device passkey prompt.
4. Complete user verification with the credential provider.
5. Verify the cloud session and show the account settings screen.
6. Explain the consequences of losing access to the device or credential provider and recommend an additional passkey.
7. Start with non-sensitive pilot data; report activation and feature engagement without collecting financial contents.

### Implementation approach

- [ ] Review the stable version's official passkey-first registration support. Its pre-auth flow includes server-side user resolution, opaque registration context, and session creation after verification. Keep it disabled until the full onboarding design is tested.
- [ ] Write a dedicated server enrollment service for **new identities only**, accepting server-validated, short-lived, single-purpose registration state. Do not let a client-chosen ID, email, or role resolve to an existing user.
- [ ] Bind the enrollment context to the intended browser registration and new account, enforce expiry and one-time use with concurrency-safe behavior. Avoid issuing sessions before successful verification. Let Better Auth perform the WebAuthn ceremony and challenge handling.
- [ ] Use the version's supported callback and lifecycle hooks to create or finalize the user; avoid orphan/duplicate accounts through idempotency, unique constraints, and controlled cleanup. Do not enable arbitrary anonymous account claiming.
- [ ] Where appropriate, use the framework's Anonymous plugin only after reviewing its account linking, cleanup, session and passkey interactions. A temporary anonymous identity is not strong authentication; do not grant access to sensitive data or assume linking works automatically.
- [ ] Add rate limiting and abuse controls for enrollment, device testing and public sign-in. Consider Cloudflare Turnstile only where necessary; make sure accessibility and low-connectivity experience are acceptable.
- [ ] Add PWA sign-in/sign-out and account settings without changing offline data storage. Support passkey cancellation, browser incompatibility, network loss, and recovery-needed messaging.
- [ ] Track aggregate sign-up attempts, successful passkey enrollments, sign-in success/failure categories, app activation and coarse country (voluntary selection or an approved aggregate measure). No raw IP addresses, raw credential IDs, session tokens, financial balances or record contents in analytics.
- [ ] Hold a controlled pilot with synthetic/low-sensitivity test data and documented participant expectations.

**Acceptance:** new-user registration succeeds without a personal email or phone number on supported devices; duplicate/replayed/expired enrollment cannot attach a key to another account or create unauthorized sessions. Unsupported browser flows fail safely. Existing test users retain their stable IDs. Pilot analytics demonstrate basic adoption.

**Important:** The passkey-first onboarding is custom integration of a supported framework feature, not zero-code. Validate security of enrollment context and user resolution before real data use. If the installed stable version cannot support the model safely, retain the controlled enrollment method and stop for review.

## 9. Phase 3 — account recovery and credential management

A passkey authenticates control of a credential, not proof of a person's legal identity. If all credentials are lost, identity recovery is especially difficult for users without email or a phone number.

### First implement

- [ ] Allow users to view, rename and add multiple passkeys, subject to recent strong reauthentication.
- [ ] Protect key registration and removal at the **server**, not just in the screen. Verify credential ownership, recent user verification and the actual purpose of the operation. Use supported framework capabilities. If necessary controls cannot be implemented reliably, disable those actions and request expert review.
- [ ] Prevent removing the last usable passkey unless another approved, verified recovery method exists; test concurrent removal requests.
- [ ] Allow session revocation and lost-device credential removal following secure authentication. Explain that revocation does not remotely erase offline data or delete copies in a password manager.
- [ ] Test provider-synced passkeys on a second device; do not assume all passkeys synchronize. Provide plain-language guidance for Google Password Manager, iCloud Keychain, Windows Hello or a supported credential manager as relevant.
- [ ] Document recovery limitations honestly and avoid a support-team override based only on name, account ID or personal trivia.

### Recovery codes (optional, separate approved design)

Investigate an established recovery mechanism allowing high-entropy, single-use recovery codes. Store only protected verifiers, not plaintext codes; bind them to the account, expire/revoke where applicable, enforce rate limits and atomic consumption, and require new passkey registration before normal access resumes. Revoke old sessions/compromised keys as appropriate. Show codes only during the approved generation flow. Recovery is an alternate authenticator and may be weaker than a passkey; have it independently reviewed before public enablement.

### Future research — trusted friends and WhatsApp

These ideas are **not** pilot requirements:

- **Trusted-friend QR:** do not make a reusable QR code a bearer credential for another person's account. A safer candidate would require multiple independent recovery approvals (for example, two of three pre-enrolled friends), purpose-bound and expiring signed recovery requests, explicit consent, rate limits, an audit trail, revocation and a new passkey ceremony. Friends must not receive financial data, session tokens or private passkeys. A single friend, a photographed QR or a compromised friend device must not be able to take over an account. Design and commission a separate threat-model review before implementation.
- **WhatsApp:** investigate the official supported messaging/webhook API, policy, pricing and account identity verification at the time of implementation. A user-initiated message is not automatically proof of identity or zero cost for all deployments. Require authenticated webhooks, binding to the intended account/registration attempt, short-lived one-time challenges, anti-replay and anti-abuse checks. Do not grant access merely because a message includes a token or a sender name.

**Acceptance:** approved credential/recovery flows preserve account identity, prevent unauthorized recovery, revoke compromised access, and explicitly report unrecoverable scenarios. Test loss of device, backup-provider availability and revocation across two devices.

## 10. Phase 4 — integrate the offline-first application and shared identity

Online passkey sign-in via the Worker is separate from local offline application access. The fact that a user was previously authenticated does not authorize new cloud requests when offline. A cached session response does not prove the session is still valid.

### Local PWA requirements

- [ ] Detect network failures through actual requests; do not rely solely on navigator.onLine.
- [ ] Keep the existing safe app-shell caching and local data format.
- [ ] Never cache authentication endpoints, challenge responses, session endpoints, or private application API responses in Workbox/service-worker caches or the CDN. Use network-only routing and appropriate `Cache-Control: no-store` on sensitive API responses; check both PWA and reverse-proxy behavior.
- [ ] No raw access tokens, session tokens or passkey secrets in offline storage. Do not trust an IndexedDB user ID to unlock cloud data.
- [ ] Define a separate, reviewed offline data-protection and local-unlock design (including encryption at rest, key storage, device loss, shared devices, forgotten unlock credentials and data deletion). Do not represent a local PIN, biometric prompt, or simply hiding UI as cryptographic protection. WebAuthn alone is not data encryption. Evaluate any WebAuthn PRF-based design separately for real platform support and recovery, rather than assuming passkeys can decrypt local data.
- [ ] Ensure sign-out/account switching locks the correct local partition, clears sensitive in-memory state, prevents cross-account rendering and does not silently destroy unsynchronized user records.
- [ ] On reconnection, require or validate a fresh cloud session before upload/download. Queue only data belonging to the correct local identity. Reject and safely retain unsynced edits if the session is invalid or another user signs in.
- [ ] Before sensitive sync endpoints exist, establish server-side record ownership, permissions and idempotency; test cross-account access.
- [ ] Decide how long data may remain accessible offline, what revocation can and cannot do offline, and what recovery means for encrypted data. Do not promise offline remote wipe or immediate enforcement while disconnected.

### Shared identity roadmap

Initially keep a single application and same-origin auth endpoints. Reuse immutable user IDs and an isolated authentication database across future authorized services. If future applications use different origins, design an explicit standards-based identity federation or central sign-in flow, with carefully reviewed audience, origin, session and cookie boundaries. Do not casually share authentication cookies across all subdomains or duplicate an authentication database per application.

**Acceptance:** the PWA still starts with an offline app shell, local access behaves according to the approved policy, no private auth/API response is cached, syncing fails closed when the server session is absent or revoked, and separate users' local/cloud data are isolated. Do not implement sensitive offline storage merely to satisfy this checklist; stop at an approved design gate first.

## 11. Test matrix

Perform automated unit/integration tests plus real-device checks. Playwright/Chromium virtual authenticators can assist protocol tests, but cannot establish real iOS/Android compatibility. Record OS, browser, device type, installed PWA versus browser tab, library versions and results.

| Area | Required test and expected behavior |
| --- | --- |
| Configuration | Missing secret, incorrect origin, wrong RP ID or absent D1 binding fails closed. |
| Initial enrollment | Authorized new test user enrolls; unauthenticated users cannot add keys to an existing account. |
| Passkey login | Correct key creates a valid session without username or password; wrong origin/RP ID or invalid assertion is denied. |
| User verification | Registration and sign-in without verified user presence/verification fail according to the required WebAuthn policy; test rejection of responses without UV. |
| Challenge handling | Invalid, expired, replayed and cross-session challenges are rejected; concurrent requests cannot bypass intended one-time use. |
| Cookies and sessions | Secure, HttpOnly and suitable SameSite attributes; expiry, logout and revocation prevent subsequent protected calls. |
| CSRF/origin | Cross-site credential-management and other unauthorized state-changing requests fail. |
| Authorization | User A cannot list, alter or delete User B's passkeys, sessions or records; changing client-supplied IDs never grants access. |
| Registration abuse | Rate limits apply across requests and Worker instances using appropriate shared enforcement, without trusting spoofable client headers. |
| Enumeration | Public responses do not needlessly disclose whether a particular user or identifier exists. |
| Multiple credentials | Add a second passkey after fresh verification, sign in with it, revoke a test key and verify behavior. |
| Recovery | Invalid, expired, reused and concurrent recovery attempts fail; lost device scenario is tested. |
| Connectivity | Connection loss during both stages of registration/sign-in yields actionable messaging; retry is safe. |
| Offline caching | Auth/session/API responses never appear in service-worker or CDN cache. Old cached state cannot authorize cloud operations. |
| Account switching | Local stores and unsynced edits remain isolated between accounts. |
| Migrations | Clean local DB and staging upgrade succeed; rollback/restore procedure is rehearsed without production data. |
| Analytics | Test logs and events contain no raw credentials, secrets, session IDs, financial records or unnecessary personal information. |
| Dependencies | Production bundle and lockfile use approved patched package versions; audit and GitHub advisories checked. |

### Device matrix

| Platform | Verify |
| --- | --- |
| Lower-cost Android, Chrome, installed PWA | Device screen lock, enrollment, login, network interruption, second-device use. |
| Recent Android, Chrome tab | Credential provider choices and availability. |
| iPhone/Safari, home-screen PWA | Passkey creation, sign-in, persistence across close/reopen and recovery behavior. |
| Windows 11, Chrome and Edge | Windows Hello or supported security key, login, cancellation. |
| Older or unsupported device/browser | Detect lack of support and show approved safe next steps; never silently weaken auth. |
| Shared or borrowed device | Explain credential choice; sign-out and local data isolation; avoid unintentionally saving a passkey into another person's account/provider. |

## 12. Phase 5 — production security and release gates

Do not treat a passing functional demo as proof of security.

- [ ] Independent review by a developer experienced in WebAuthn, Worker security, session management, account recovery and privacy **before real sensitive financial data is used**.
- [ ] Review all enabled auth routes, permission checks, framework defaults and deployment configuration. Disable unnecessary plugins and endpoints, including alternate sign-in methods not intentionally offered.
- [ ] Validate explicit RP ID/origin, mandatory server-side user verification, secret storage/rotation, session expiry/revocation, recent-auth checks for sensitive changes, CSRF, rate limits and replay prevention.
- [ ] Confirm authorization for every application route. Authentication success is not data access permission.
- [ ] Review CSP, XSS risks, third-party JavaScript, dependency integrity, browser storage and service-worker update behavior. Apply appropriate security headers without breaking the existing app.
- [ ] Review Cloudflare rate-limit controls with known trusted proxy configuration (including CF-Connecting-IP when appropriate). Use shared/persistent enforcement for sensitive distributed endpoints where supported and tested; do not rely on Worker-local memory alone. Avoid locking out large groups that share a NAT/IP.
- [ ] Validate encryption, device/local key management, recovery of data, revocation and backup separately from identity.
- [ ] Establish monitoring, dependency updates, incident response, backup/restore, data retention/deletion, and support procedures. Review regional privacy/data residency obligations prior to rollout.
- [ ] Verify permanent domain, isolated environment secrets, production migrations, deployment rollback, and documented user recovery messaging.
- [ ] Obtain owner approval for production rollout and release scope.

Avoid enabling a fallback that undermines the security of the primary passkey method. The account's actual security depends on its weakest recovery or sign-in path.

## 13. Costs and estimated effort

Better Auth and SimpleWebAuthn have MIT licenses; the recommended self-hosted framework does not impose a per-passkey or per-login license fee. A Worker and D1 still incur Cloudflare usage charges if limits are exceeded. Cloudflare documentation at the time of planning lists D1 free-tier allowances of 5 million rows read/day, 100,000 rows written/day and 5 GB total storage; check the current plan, Worker CPU/requests, database limits, rate-limit/analytics charges and usage alerts before a pilot. Do not count WhatsApp or email/SMS delivery as inherently free.

| Work item | Rough hands-on estimate |
| --- | --- |
| Standalone proof of concept | 1–2 days |
| Worker/D1 integration | 1–2 days |
| PWA registration and UI | 1–2 days |
| Session validation and protected API | 1–2 days |
| Basic recovery design and implementation | 2–4 days or longer |
| Compatibility/security testing | 2–5 days or longer |

These are rough planning estimates for working with Codex, not a quote or a guarantee. Independent review, encrypted offline data, advanced recovery, localization, deployment and remediation are additional work. Some activities overlap.

## 14. Official documentation and research references

Use the current stable-version documentation matching the installed packages. Recheck advisories immediately before installing and deploying.

- Better Auth repository and MIT license: https://github.com/better-auth/better-auth
- Better Auth stable releases: https://github.com/better-auth/better-auth/releases
- Better Auth security advisories: https://github.com/better-auth/better-auth/security/advisories
- Better Auth installation: https://better-auth.com/docs/installation
- Native D1 support (v1.5 release notes): https://better-auth.com/blog/1-5
- Better Auth database schema and migrations: https://better-auth.com/docs/concepts/database
- Better Auth Cloudflare integration: https://better-auth.com/docs/guides/cloudflare
- Better Auth TypeScript client: https://better-auth.com/docs/concepts/client
- Better Auth passkey plugin, RP ID/origin, user verification, enrollment: https://better-auth.com/docs/plugins/passkey
- Better Auth anonymous plugin (optional, investigate only): https://better-auth.com/docs/plugins/anonymous
- Better Auth security guidance: https://better-auth.com/docs/reference/security
- Better Auth rate limiting: https://better-auth.com/docs/concepts/rate-limit
- SimpleWebAuthn: https://github.com/MasterKale/SimpleWebAuthn
- SimpleWebAuthn documentation: https://simplewebauthn.dev/docs/
- Hanko alternative: https://github.com/teamhanko/passkeys
- Cloudflare Worker configuration: https://developers.cloudflare.com/workers/wrangler/configuration/
- Cloudflare static asset routing: https://developers.cloudflare.com/workers/static-assets/binding/
- Cloudflare D1 documentation: https://developers.cloudflare.com/d1/
- Cloudflare D1 pricing: https://developers.cloudflare.com/d1/platform/pricing/
- Cloudflare Workers pricing: https://developers.cloudflare.com/workers/platform/pricing/
- WebAuthn specification: https://www.w3.org/TR/webauthn-3/

## 15. Progress tracker

Maintain a copy of this checklist in the project's implementation status file. Mark completion only after evidence is recorded.

- [ ] Phase 0: repository review, test environment and scope approved.
- [ ] Phase 1: isolated Worker/D1 passkey proof of concept verified.
- [ ] Phase 2: no-email onboarding and synthetic-data pilot verified.
- [ ] Phase 3: secure recovery/credential management designed, tested and reviewed.
- [ ] Phase 4: offline data-protection and sync design approved, then integrated and tested.
- [ ] Phase 5: independent review, remediation and production release gates completed.

### Recommended next step

Begin with Phase 0. Ask Codex to inspect the repository and propose the smallest possible **separate test project** before implementing any changes. The goal is to learn how much of the difficult work Better Auth handles for NovoApps, while avoiding security debt and preserving the existing PWA.

