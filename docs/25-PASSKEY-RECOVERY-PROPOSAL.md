# Phase 3 proposal — keeping access after device loss

Draft for review on 1 January 2027. Applies only to the isolated pilot in
`experiments/passkey-pilot`. See the [implementation plan](NovoApps-Passkey-Authentication-Implementation-Plan.md)
and [Phase 2 evidence](23-LEARNING-IMPLEMENTATION-STATUS.md).

## Safeguarding requirements

No spouse, relative, facilitator, organization or trusted contact automatically
gets access to a person's private account or records. Someone trusted today may
later exert pressure. Never require permission or participation from family.
Offer Guest learning without enrollment. Avoid sensitive previews and
notifications. Keep sign-out visible and explain that a person who knows a
shared phone's PIN may also be able to use its passkeys. A biometric check
cannot prevent coercion. Signing out elsewhere may be noticed. Let the user
choose when it is safe to act. See the [Safety Net technology safety plan](https://www.techsafety.org/resources-survivors/technology-safety-plan).

Before any community trial, invite confidential, voluntary input from women
in rural Kenya and local safeguarding specialists. Ask about shared phones,
literacy, privacy, connectivity and safe storage without asking anyone to
disclose abuse. Never involve a relative as a condition of participation.

## Approved scope

The user approved **3A only** for local synthetic accounts. Build passkey management and
session revocation first. Decide separately whether to pilot a recovery card
after reviewing the risk of theft. Leave email optional and outside the first
implementation. No hosted resources, external messages, learner linking or
production changes are included.

## What happens to a learner

| Situation | Recommended experience |
|---|---|
| Replacing a working phone | Keep the old phone until a sign-in succeeds on the replacement and the same practice record appears. |
| Lost phone, another passkey available | Sign in on a trusted device. Sign out other sessions, confirm a remaining credential works, then remove the compromised credential if appropriate. |
| Credential provider can restore a synced passkey | Follow the provider’s restore process, then try ordinary sign-in. A shared credential may appear on several devices. Removing it can disable all copies for this account. |
| Only an open session remains | Require fresh passkey verification before changing credentials. An unlocked shared browser alone cannot authorize a replacement. |
| No usable passkey or previously approved recovery option | Explain that the old account cannot be restored. Offer a separate new account without merging records. A nickname, device possession, profile ID or support request cannot establish ownership. |
| Offline | Explain that account changes need connectivity. Keep local learning data untouched. Never queue recovery or show revocation as successful before server confirmation. |

Remote sign-out cannot erase offline data. Removing a passkey registration
cannot delete a credential from a password manager. Account access does not
by itself restore locally stored progress or encrypted data.

## 3A — Manage access while a passkey still works

Add English and Spanish account settings with **Your Passkeys**, **Add Passkey**,
**Rename**, **Remove** and **Sign Out Other Sessions**. Show friendly labels and
registration dates. Explain that a label is user supplied. Avoid claiming that
each entry identifies a physical device. Suggest a second independent credential,
especially before changing phones. On shared devices warn that anyone able to
unlock the same device profile may be able to use its passkeys.

1. Use the existing authenticated session to identify the account. Keep the
   public registration path exclusively for new accounts. Keep the Alice and
   Bob fixtures separate. Their test inbox cannot authorize sensitive changes.
2. Require a fresh verified passkey for management. Bind approval on the server
   to the same account, session, action and target. Propose a two-minute,
   single-use approval. Cancel on logout, expiry or changed identity. A newly
   issued session timestamp alone is insufficient.
3. Review the pinned [Better Auth passkey APIs](https://better-auth.com/docs/plugins/passkey)
   and [session controls](https://better-auth.com/docs/concepts/session-management).
   Confirm the Worker can establish which credential was just verified. Keep
   direct management endpoints closed until equivalent checks cover every path.
   If the necessary proof is unavailable, leave the operation disabled.
4. For removal, require verification using a different retained credential.
   Enforce ownership and at least one remaining credential in the same atomic
   database operation. Two simultaneous removals must never leave zero keys.
   A planned recovery card does not count as a remaining credential.
5. Offer explicit revocation of all other sessions. Show the result separately
   from credential removal. Recheck server state after interruption. Never
   silently retry an uncertain mutation. Preserve the original account ID,
   practice record and unrelated sessions belonging to other accounts.
6. Record only event category, outcome and time in pilot diagnostics. Exclude
   secrets, raw credential or session identifiers, nicknames and IP addresses.
   No new analytics export. Keep permission checks independent of reporting.

### Evidence needed before expanding

- Exercise two independent virtual authenticators, two browser sessions and
  another synthetic user. Confirm both keys reach the same record and that
  other users' credentials and sessions remain unchanged.
- Verify cancellation, stale approvals, an offline interruption, last-key
  protection, concurrent removal and revocation on the next protected request.
  Confirm the retained passkey still works after the lost one is removed.
- Repeat the local Windows walkthrough. Record browser, OS and authenticator
  type without recording secrets. A separate approved HTTPS pilot is needed
  for physical Android and cross-device sync tests. Keep localhost credentials
  separate from any future hosted relying party.
- Rebuild, rerun Phase 1 and 2 tests and check existing IDs. Roll back by
  disabling the new routes and UI while preserving data and revocations.
  Never restore revoked credentials from an old snapshot as routine rollback.

## 3B — Optional handwritten recovery codes

Assume no printer. Offer a private handwritten option first, with short,
clearly separated groups, unambiguous characters and a private copy check.
Printing is optional. Allow skipping this step if there is no safe storage.
Never recommend a photo, screenshot, shared chat or QR copy. Anyone holding
the complete secret could use it, including someone with access to synced photos.

**Separate decision and independent review required.** A card helps someone
without email or a spare device. Anyone who copies a usable card could take
over the account if it is the only recovery proof. For a shared printer or a
public computer, prefer a private handwritten copy. Do not issue cards by default.

For a synthetic trial, evaluate one high-entropy, single-use code with a
non-secret account locator. Use an established recovery mechanism. Show the
code once after fresh verification, with a bilingual warning to keep it
separate from the device. No reusable QR login, emailed copy, automatic
download, browser persistence or server-side plaintext. Regeneration revokes
the prior card. See [NIST SP 800-63B, saved recovery codes](https://pages.nist.gov/800-63-4/sp800-63b.html).

Keep only a protected verifier. Limit attempts, use generic errors and
consume the code atomically into a short, restricted enrollment flow.
Do not grant normal access until a new passkey is verified. Revoke previous
sessions and compromised access before restoring normal use. Preserve the
same identity. Require a reviewed interruption policy before implementation,
including what happens if connectivity fails after consuming the only code.
Test lost, copied, replaced, already-used and concurrently submitted cards.
Do not approve card-only recovery for sensitive workspace data in this pilot.

## 3C — Optional verified email

Defer until separately approved. Start with security notifications or a
supplemental proof. Do not allow mailbox access alone to replace a passkey.
Require fresh passkey verification to add or change an address and confirm
mailbox ownership. Never treat a generated pilot address as a real mailbox.
Keep existing CMS verification, invitations and password recovery separate.
Review privacy, address changes, delivery failures and lost-mailbox scenarios
before testing even a simulated recovery flow.

## 3D — Trusted-person research only

No single helper should be able to take over an account. Evaluate coercion,
collusion, changing relationships and safe withdrawal with safeguarding
specialists before deciding whether any such scheme should exist. No helper
receives a complete recovery code, QR credential or access to private data.

## Boundaries for the next decision

Phase 3A helps only while a usable passkey remains. If someone has just one
device and no independent backup, the lockout risk remains. Before a broader
pilot, decide whether the benefit of a paper fallback outweighs that risk
and whether a second proof is required. Trusted friends, WhatsApp, support
overrides, encrypted-data recovery and automatic profile linking are outside
this proposal.
