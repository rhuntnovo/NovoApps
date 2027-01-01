# ADR 0004: Use Cloudflare D1 for Central Control and CMS Content

**Status:** Accepted  
**Date:** 2026-10-20

## Context

The platform needs shared relational databases for two distinct concerns:

1. Platform identity, membership, and configuration
2. Course authoring, translation, versioning, and publishing

These workloads are centrally managed and do not require one database per tenant.

## Decision

Use separate Cloudflare D1 databases:

```text
access-control
course-content
```

### `access-control`

Stores platform-level data such as:

- Better Auth tables
- Users
- Sessions
- Workspaces
- Workspace memberships
- Invitations
- Roles
- Permissions
- Workspace registry
- User preferences
- Platform configuration
- Audit metadata

### `course-content`

Stores course-authoring data such as:

- Courses
- Modules
- Pages
- Content blocks
- Canonical content
- Translations
- Localizations
- Versions
- Reviews
- Approvals
- Publishing records
- Media references

## Rationale

Keeping control and content separate:

- Reduces coupling
- Allows independent schema evolution
- Keeps authentication workload separate from CMS workload
- Improves conceptual clarity
- Simplifies backup and migration strategies

## ORM

Use **Drizzle ORM** for schema definitions and migrations unless a simpler direct-SQL approach is clearly preferable for a specific operation.

## Consequences

The Learning PWA does not query `course-content` directly for routine course presentation.

Published content is exported from the CMS into versioned JSON/media packages distributed through Cloudflare storage/CDN.

## Naming clarification (2026-11-06)

The original `nvi-control` / `nvi-content` names are replaced as the preferred names for future production databases because the databases serve the multi-provider NovoApps platform, not only New Vines International. Use one shared `access-control` database for platform identities and provider-scoped grants, and one shared `course-content` database for courses from multiple providers. This does not create one database per provider.

As of January 1, 2027 the local emulator uses `access-control-local` and `course-content-local`. The rename preserves binding names, database IDs and persistence paths. As of December 24, 2026 staging uses `access-control-staging` and `course-content-staging`. Production `access-control` and `course-content` have since been provisioned and imported; see docs/16 and ADR 0019. Staging D1 remains a separate point-in-time copy.
