Workers `novoapps-api`, `novoapps-cms`, and `novoapps-platform` are deployed at `api.novoapps.org`, `cms.novoapps.org`, and `app.novoapps.org`; the static Workers have `workers_dev` disabled. Production `access-control` and `course-content` D1 databases are bound to the API and populated from the verified current-local snapshot; see docs/16 for IDs and safeguards. Hosted account and CORS smoke checks pass. Before using the CMS, the owner must configure Mailgun in the hosted portal, verify the mailbox, and exercise a real invitation/reviewer flow. The live `novoapps-content` CORS policy permits both `courses.novoapps.org` and `cms.novoapps.org` for GET/HEAD requests.
# NovoApps Domain, Routing, and Shared Platform Architecture

**Status:** Recommended architecture / implementation guide  
**Last updated:** 2026-11-06  
**Audience:** Developer, local Codex agent, and future NovoApps contributors  
**Repository:** `NovoApps`  
**Initial application:** NewVines Learning PWA (`apps/newvines-learning/`)

## 1. Purpose

Define a scalable hostname, URL routing, deployment, repository, and shared-services strategy for NovoApps. The initial delivery is the NewVines Learning progressive web app (PWA) and a content management system (CMS), but the platform is expected to grow to support:

- Multiple educational content providers, not just NewVines International.
- Shared account registration, email invitations, authentication, memberships, roles, and permissions.
- An offline-capable inventory management application.
- Personal and business finance/accounting applications.
- Additional independent applications over time.

**Guiding principle:** Independent applications and deployments should reuse a common identity/workspace/authorization platform without becoming one tightly coupled monolith.

This document is an architectural recommendation, **not** an instruction to refactor or deploy everything immediately. Preserve current working behavior and implement changes incrementally.

## 2. Existing Context

- Current learning app: `https://courses.novoapps.org/`
- Current Cloudflare Worker name: `novoapps-courses`; its public hostname is `https://courses.novoapps.org/`.
- Public domain: `novoapps.org` is active in the intended Cloudflare account.
- Current frontend stack: Vite, Preact, and TypeScript.
- Existing learning capabilities: self-paced courses, guided narration, offline PWA behavior, course JSON, and planned OPUS audio stored in Cloudflare R2.
- Existing repository conventions: `NovoApps` repository with `apps/newvines-learning/` and planned `apps/platform-web/`.
- Proposed data services: Cloudflare D1, R2, and Cloudflare Workers.

## 3. Recommended Production Hostnames

| Hostname | Primary purpose | Near-term status |
|---|---|---|
| `novoapps.org` | Public-facing organization/product website | Reserve |
| `app.novoapps.org` | Account portal, workspace selection, app launcher, invitations, platform admin | Build as shared platform matures |
| **`courses.novoapps.org`** | Multi-provider, offline-capable learning PWA | **Configured on Worker `novoapps-courses`** |
| **`cms.novoapps.org`** | Course authoring, translations, audio narration, versioning, publishing | Target Worker `novoapps-cms`; hosting readiness pending |
| `api.novoapps.org` | Public API gateway/entry point for shared and app services | Introduce as APIs develop |
| `inventory.novoapps.org` | Offline inventory PWA | Future |
| `finance.novoapps.org` | Personal/business finance PWA | Future |
| `admin.novoapps.org` | Optional dedicated platform administration interface | Optional; avoid until needed |

**Decision:** Name the learning hostname by its capability (`courses`), not by its initial provider (`newvines`). NewVines is a content provider, not the domain-level product identity.

### 3.1 URL path conventions

Use path segments for resources or provider-specific navigation **within an application**, and subdomains for independently deployed applications.

Suggested *illustrative* learning URLs (final routes can be refined):

```text
https://courses.novoapps.org/
https://courses.novoapps.org/newvines
https://courses.novoapps.org/newvines/foundations-of-godly-money-management
https://courses.novoapps.org/provider-b/course-slug
```

Suggested CMS URLs:

```text
https://cms.novoapps.org/
https://cms.novoapps.org/providers/newvines
https://cms.novoapps.org/courses/{courseId}/edit
https://cms.novoapps.org/courses/{courseId}/translations
https://cms.novoapps.org/courses/{courseId}/narration
https://cms.novoapps.org/courses/{courseId}/publish
```

Suggested platform URLs:

```text
https://app.novoapps.org/
https://app.novoapps.org/workspaces
https://app.novoapps.org/invitations
https://app.novoapps.org/admin
```

**Important:** `newvines` and other readable slugs are presentation/routing values, **not** database primary keys. Use durable IDs for providers, workspaces, courses, published versions, and audio objects. Plan for slug changes and redirects.

### 3.2 Why the CMS gets its own subdomain

The CMS and learning PWA *could* share one hostname (for example, `/admin`), but deploy them separately:

- The offline learner has its own service worker, IndexedDB/local storage, cache policy, and installable PWA identity.
- CMS access and security requirements are more privileged than learner access.
- CMS and learner can deploy independently.
- Course editing and course rendering can share packages and APIs without sharing the same frontend deployment.
- Hostname isolation prevents service-worker scope and same-origin browser storage collisions.

**Recommended:** `courses.novoapps.org` and `cms.novoapps.org` are independent frontend applications. They can still use shared authentication and backend services.

## 4. Platform Architecture

```text
                        NOVOAPPS SHARED PLATFORM
                     app.novoapps.org (portal)
                  api.novoapps.org (public API)
                                  |
                 Common identity / authorization / workspaces
                                  |
                +-----------------+------------------+
                |                 |                  |
      courses.novoapps.org  cms.novoapps.org   inventory.novoapps.org
       Learning PWA         Authoring CMS        Inventory PWA
                |                 |                  |
                +-----------------+------------------+
                                  |
                     Dedicated application APIs
                                  |
               Cloudflare D1 / R2 / service bindings
```

### 4.1 Shared platform service responsibilities

Platform-level functionality should be implemented once:

- User identity, registration, verified email, account recovery, and secure sessions.
- Invitation generation, email delivery, acceptance, expiration, and revocation.
- Workspace/organization creation and workspace membership.
- Application access/entitlements by workspace and user.
- Roles and permissions, with app-specific capabilities layered on top.
- User's available workspaces and accessible applications.
- Consistent authorization checks, logging, and security boundaries.

**Example:** One user can be an instructor in a NewVines workspace and the owner of an unrelated business inventory workspace, using the same account while keeping all business data isolated.

### 4.2 Authentication and authorization rules

- Prefer an established, maintained authentication solution/library or provider rather than building passwords, session lifecycle, recovery, and security controls from scratch.
- Centralize identity, but never treat successful authentication as authorization to access all workspaces or apps.
- Enforce workspace, app, role, and resource permissions **server-side on every API operation**.
- Frontend permissions only control UX; they are not the security boundary.
- Design a secure cross-subdomain sign-in strategy using standard OAuth/OIDC patterns where appropriate. Do **not** rely on sharing localStorage between subdomains. Avoid casually sharing broad-domain cookies without security review.
- Prefer secure, HttpOnly cookies and CSRF protections for browser sessions where applicable; carefully design CORS, token audience, and token expiration for APIs.
- Privileged CMS actions (editing/publishing) need distinct server-side permissions from course consumption.
- Protect provider boundaries and all application APIs from IDOR/cross-tenant access.

### 4.3 Offline PWA requirements

- Users must be able to read previously downloaded course content when offline.
- Cache course packages and approved media with explicitly versioned manifests; store structured offline data in IndexedDB as needed.
- An offline user session does not authorize arbitrary server changes: recheck authorization whenever an online sync occurs.
- Define offline session grace/expiry, revocation limitations, and device data protection explicitly.
- Scope the learning PWA service worker and web manifest to `courses.novoapps.org`.
- The CMS should **not** be automatically included in the learner's offline service-worker scope.

## 5. Multi-Provider Content Model

Do not hard-code NewVines into shared content APIs, database relationships, or permission checks.

Distinguish at least:

| Concept | Description | Example |
|---|---|---|
| `ContentProvider` | Organization producing/publishing courses | NewVines International |
| `Course` | Educational material owned/published by provider | Foundations of Godly Money Management |
| `Workspace` | Membership and authorization boundary for collaborators | NewVines Content Team |
| `CourseVersion` | Immutable published version used by learners | Published v3 |
| `Locale` / translation | Localized copy of course content | Spanish (Nicaragua) |
| `AudioAsset` | Recorded/AI narration object metadata | OPUS file in R2 |

A content provider and a workspace may be related, but **do not assume they are the same entity** or that there will always be a 1:1 relationship.

Content publishing recommendations:

1. CMS edits drafts and publishes immutable versions.
2. Learner requests a course's current published version, language, and media manifest.
3. PWA stores versioned offline assets, including necessary narration/audio, by stable IDs.
4. Updates do not unexpectedly overwrite a learner's in-progress downloaded content.
5. R2 object paths should use unique IDs rather than mutable titles or slugs.
6. Separate learner `read` access from author/editor/reviewer/publisher permissions.

For media, OPUS narration can be recorded in the CMS and uploaded to R2; associate each asset with durable metadata and a specific content/narration version. AI-generated narration should only be offered when the appropriate provider/model configuration and securely stored credentials are present; do not expose provider API keys to frontend code.

## 6. Backend and Data Boundaries

Suggested initial arrangement:

| Data/service | Recommended ownership |
|---|---|
| Users, workspaces, app memberships, invitations, provider registry | Central platform D1 |
| Courses, content blocks, translations, publishing metadata, narration metadata | Content data store(s) |
| Inventory items, stock transactions, locations | Inventory data store(s) |
| Narration, media files, published asset bundles | Cloudflare R2 |
| Platform API and application APIs | Separate Workers/services with private service bindings where appropriate |

**Database partitioning decision:** Start with a tenant-scoped shared content database unless isolation/scale requirements justify per-provider D1 databases. Per-workspace databases may suit inventory or other apps, but require database provisioning, routing, migrations, backup, and operational tooling. Do not impose per-workspace databases everywhere by default.

`api.novoapps.org` is a **logical public API entry point**, not a requirement to create one giant Worker. Privately invoked application Workers using Cloudflare Service Bindings can preserve modular boundaries. Public routes should expose only authorized endpoints.

## 7. Repository Layout (Incremental Target)

Keep the existing `apps/newvines-learning/` name until there is a clear reason to rename it. The public domain does not need to match the source folder or Worker name.

```text
NovoApps/
├── apps/
│   ├── platform-web/           # Account portal / app launcher
│   ├── platform-api/           # Shared platform API Worker
│   ├── newvines-learning/      # Existing course viewer (future generic learner)
│   ├── content-cms/            # CMS frontend
│   ├── inventory-web/          # Future inventory PWA
│   └── finance-web/            # Future finance PWA
├── packages/
│   ├── auth-client/            # Reusable authentication client
│   ├── api-client/             # Shared typed API client
│   ├── ui/                     # Shared design system/components
│   ├── types/                  # Shared contracts and DTO types
│   ├── offline-sync/           # Shared primitives, not app-specific rules
│   └── course-renderer/        # Viewer/preview rendering reused by CMS
├── services/
│   ├── content-api/            # Content-specific backend
│   └── inventory-api/          # Inventory-specific backend (future)
├── database/
│   ├── platform/
│   ├── content/
│   └── inventory/
└── docs/
    ├── architecture/
    ├── authentication/
    ├── deployment/
    └── applications/
```

This is a **target structure**; do not create empty apps/services or perform a sweeping monorepo reorganization just to match the diagram.

### 7.1 Code sharing rules

- Extract `course-renderer` so CMS preview and learner use consistent rendering behavior.
- Shared UI components belong in `packages/ui`; business workflows stay in each app.
- Share API contracts/types, but avoid importing backend persistence internals into browser applications.
- Share offline sync primitives where appropriate, but preserve domain-specific conflict rules in each application.
- Avoid direct cross-application reads into unrelated tenants' databases.

## 8. Cloudflare Implementation: Learning Custom Domain

**Objective:** Serve the existing Learning source folder from Worker `novoapps-courses` at `https://courses.novoapps.org`.

### 8.1 Dashboard procedure

1. Confirm `novoapps.org` is active in the Cloudflare account/zone intended for deployment.
2. Open **Workers & Pages** and select Worker **`novoapps-courses`**.
3. Open **Settings → Domains & Routes** (names may shift with Cloudflare UI updates).
4. Choose **Add → Custom Domain**.
5. Enter **`courses.novoapps.org`**.
6. Allow Cloudflare to provision the DNS mapping and certificate; check for an existing conflicting DNS record before applying.
7. Test `https://courses.novoapps.org` including deep-link refresh, PWA installation, course content and media loading, offline use, and API calls.
8. Only after validation, update links/QR codes and decide how long to retain the old `workers.dev` hostname.

If Cloudflare settings are managed in Wrangler, keep the custom domain in the actual app's configuration to avoid drift. **Do not replace existing `wrangler.jsonc` with the example below**; merge its route setting into current configuration and keep bindings, assets, and compatibility settings intact.

Illustrative config excerpt:

```jsonc
{
  "name": "novoapps-courses",
  "routes": [
    {
      "pattern": "courses.novoapps.org",
      "custom_domain": true
    }
  ]
}
```

> Validate Wrangler version and the currently supported custom-domain syntax against current Cloudflare documentation before changing production configuration.

### 8.2 PWA manifest guidance

Illustrative settings for a generic NovoApps learning PWA:

```json
{
  "id": "/",
  "name": "NovoApps Courses",
  "short_name": "Courses",
  "start_url": "/",
  "scope": "/",
  "display": "standalone"
}
```

Merge these fields with existing icon, color, and other manifest properties. Decide deliberately whether provider branding should appear within the app rather than in its globally installed identity.

### 8.3 New custom-domain origin

The custom hostname is a distinct browser origin from any previous hostname. IndexedDB, service worker registration, Cache Storage, localStorage, and installed PWA state do not transfer between origins. There are currently no users relying on the previous hostname, so no user-data migration, redirect, or transition period is required.

Migration checklist:

- [ ] Confirm absolute API URLs, asset paths, `fetch` destinations, CORS, and CSP allowlists for the new origin.
- [ ] Test direct route loading/refresh on the new hostname.
- [ ] Verify `manifest.webmanifest`, service-worker registration, `start_url`, and `scope`.
- [ ] Test fresh installs on desktop, Android and iOS.
- [ ] Test cached course JSON, IndexedDB data, images, OPUS audio, guided narration, and full airplane-mode reading.
- [ ] Confirm deployed Worker route behavior in production and no conflicting DNS/custom-domain setup.

The R2 published-content CORS allowlist was updated on 2026-11-06 and verified on the live `novoapps-content` bucket. It allows `https://courses.novoapps.org` and the existing local development origins. The previous Worker origin is not retained in the policy. Wrangler disables the new Worker's `workers.dev` endpoint; the previous Worker resource itself is not deleted by this configuration.

### 8.4 CMS Worker readiness

CMS Worker `novoapps-cms` is deployed at `https://cms.novoapps.org`, including preview at `/preview/`. The API/account portal are hosted separately with authenticated access and exact HTTPS origins. Local bypass and owner bootstrap remain loopback-only. See ADR 0019 and docs/16/20 for security corrections and remaining readiness validation.

### 8.5 API hostname and CMS namespace

The shared API hostname is `https://api.novoapps.org`; CMS requests use `/cms` and account/platform requests use `/platform`, for example `https://api.novoapps.org/cms/v1/...` and `https://api.novoapps.org/platform/v1/...`. The existing Hono routes remain internal at `/api/v1/...`; the Worker entrypoint maps the external prefixes to those routes and restricts platform routes to account/email administration plus the account app's course list. Unknown paths return 404. Future application APIs can use sibling namespaces such as `/inventory` without creating a hostname for each one.

The reproducible `npm.cmd run build:cms:hosted` command builds the CMS and platform clients with their separate API prefixes, builds the Preact preview at `/preview/` under the CMS hostname, and packages it into the CMS static Worker assets. `VITE_API_BASE_URL` is build-time only. With it unset, local development continues using the Vite `/api` proxy. Authenticated browser requests include credentials, and CMS draft image/audio URLs are prefixed to the API namespace in the editor and transient preview payload only; saved curriculum paths are not rewritten. Private media and preview elements use credentialed CORS only for the CMS API origin; public R2 media remains anonymous.

CMS-to-API and platform-to-API requests are cross-origin, so the API allows only exact `https://cms.novoapps.org` and `https://app.novoapps.org` origins with credentials and required preflight methods/headers. The preview is served on the CMS origin; cookies stay host-only to `api.novoapps.org`. The API retains server-side origin/CSRF checks and resource authorization; CORS is not an authorization boundary. A separate `HOSTED_CMS=true` mode validates HTTPS hostnames, authenticated R2 storage, required D1 bindings, Better Auth and credential secrets, and external-email mode. Missing configuration returns 503, and all other non-loopback requests remain denied. Control D1 migration `0003_platform_request_limits.sql` adds atomic IP/email HMAC-keyed limits for account/sign-in endpoints; no raw IP or email is stored. Hosted email requires a verified external provider configuration before invitations, registration or new verification/recovery sends proceed.

Workers `novoapps-cms`, `novoapps-platform` and `novoapps-api` are deployed at cms/app/api hostnames with `workers_dev` disabled. Production D1 `access-control` and `course-content` are bound and imported from a verified local snapshot; see docs/16 for IDs/verification. Mailgun accepted the queued verification/test messages after the dispatch fix. Reviewer/device flows, recovery/backup rehearsal and monitoring remain follow-up validation. Security fixes are deployed and staging media now uses the separate private `novoapps-drafts-staging` bucket, seeded from its original verified snapshot with all 43 objects read back/checksum verified. Existing production media and staging databases were not changed. See ADR 0019 and docs/20. Public curriculum CORS permits courses.novoapps.org and cms.novoapps.org for GET/HEAD.

## 9. Implementation Phases

### Phase 1 — Domain and deployment (2026-11-06 status)

- [x] Verify control of the `novoapps.org` Cloudflare zone (user-confirmed).
- [x] Add `courses.novoapps.org` custom domain to Worker `novoapps-courses` (user-confirmed).
- [x] Merge domain configuration into `newvines-learning/wrangler.jsonc`.
- [x] Add `https://courses.novoapps.org` to the live `novoapps-content` R2 CORS policy; old Worker origin removed because there are no existing users.
- [x] Update current user-facing Learning URLs to `https://courses.novoapps.org`.
- [ ] Validate custom-domain behavior and fresh-install/offline lifecycle.
- [x] Record production, staging, and local environment hostname conventions.

### Phase 2 — Shared accounts/workspaces

- [ ] Evaluate maintained auth solutions for Cloudflare Workers/D1 and offline use.
- [ ] Model users, workspaces, app entitlements, workspace membership, invitations, and permission grants.
- [ ] Define cross-app login/logout, session refresh, recovery, revocation, and security requirements.
- [ ] Implement server-side tenant and app authorization.
- [ ] Introduce `app.novoapps.org` and platform API as needed.

### Phase 3 — Multi-provider CMS

- [ ] Deploy `cms.novoapps.org` as an independent application.
- [ ] Model content providers independently of workspaces.
- [ ] Extract shared course rendering into `packages/course-renderer/`.
- [ ] Implement draft/publish/version lifecycle, translations, audio recording, and R2 media handling.
- [ ] Make learner capable of showing courses from multiple providers.
- [ ] Enforce provider/workspace permissions on every authoring operation.

### Phase 4 — Additional apps

- [ ] Add `inventory.novoapps.org` as a standalone offline-first app.
- [ ] Reuse account, invitation, workspace, authorization, UI, and relevant sync primitives.
- [ ] Keep inventory business rules and storage isolated from course content logic.
- [ ] Add finance or other applications later without duplicating account infrastructure.

## 10. Decisions and Non-Goals for Codex

### Decisions

1. **Public learning domain:** `courses.novoapps.org`.
2. **CMS domain:** `cms.novoapps.org`, separately deployable on target Worker `novoapps-cms` after hosted CMS readiness.
3. **Shared platform:** `app.novoapps.org` (portal) and `api.novoapps.org` (logical public API).
4. **Application domain convention:** each materially independent app gets a dedicated subdomain.
5. **Provider convention:** providers are identified within courses by route and metadata, not their own default hostname.
6. **Auth/workspace strategy:** shared platform identity and membership; per-app and per-workspace server-side authorization.
7. **Repository:** retain existing `apps/newvines-learning/` and evolve incrementally.
8. **Storage:** use D1 and R2 appropriately, selecting tenant partitioning per application.

### Non-goals (for initial domain migration)

- Do not rewrite the learning viewer or change its working course format solely to change the hostname.
- Keep the GitHub repository and `newvines-learning/` source folder; the deployment Worker is intentionally named `novoapps-courses`.
- Do not implement inventory/finance apps yet.
- Do not build a new custom password authentication system as part of domain setup.
- Do not add new databases for each provider without a documented operational requirement.
- Do not publish a CMS at `/admin` under the learning PWA unless the separate-CMS approach is explicitly reconsidered.

## 11. Developer / Codex Working Instructions

When an implementation request references this architecture:

1. Inspect the **existing repository and current Wrangler/Vite/PWA configuration first**; do not assume this document describes all current files or deployment details.
2. Favor the smallest safe changes necessary for the requested phase.
3. Avoid touching current offline or narration behavior unless required, and test after any relevant change.
4. Keep domain/endpoint values environment-configurable; do not hardcode production URLs throughout client code.
5. Keep auth credentials and API secrets out of frontend bundles; use server-side secret management.
6. Use stable entity IDs and explicit workspace/provider scoping for all content data models.
7. For each change, report changed files, configuration steps, migrations, commands, and verification steps.
8. If a proposed change requires modifying identity architecture, CORS, service-worker scope, database partitioning, or sync behavior, explain consequences before making broad changes.
9. Keep this architecture file updated when significant decisions are finalized.

## 12. Items Requiring Follow-up Design

- Final authentication provider/library and cross-subdomain SSO/session mechanism.
- Workspace-to-provider relationships and course-sharing permissions.
- Whether published course catalogs may be accessed anonymously.
- Offline session lifetime, revocation policy, and sensitive local data handling.
- D1 tenant partitioning for each domain-specific application.
- Central/API Worker layout and staging/production hostnames.
- R2 publishing/download strategy and cache invalidation by course version.
- Whether external providers eventually require branded custom domains.

## 13. Official Documentation References

Cloudflare implementation details and browser PWA behavior should be checked against the latest official guidance before deployment:

- Cloudflare Workers Custom Domains: <https://developers.cloudflare.com/workers/configuration/routing/custom-domains/>
- Cloudflare Workers Routes: <https://developers.cloudflare.com/workers/configuration/routing/routes/>
- Cloudflare Workers Service Bindings: <https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/>
- Cloudflare D1: <https://developers.cloudflare.com/d1/>
- Cloudflare R2: <https://developers.cloudflare.com/r2/>
- MDN Web App Manifest: <https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest>
- MDN Service Worker API: <https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API>

---

**Summary:** Move the current NewVines learner to `courses.novoapps.org`; keep `cms.novoapps.org` as a separately deployed authoring app; develop shared identity, invitations, workspaces, and authorization under the NovoApps platform; and reuse foundational packages for future inventory, finance, and other PWAs without coupling their business data or deployments.
