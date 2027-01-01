# NovoApps local passkey pilot

Use only on a trusted development computer with a disposable browser profile.
Anyone with access to the local inbox can sign in as either synthetic user.
The inbox remains available for repeat enrollment during a run. No external mail,
learner profiles, CMS accounts, remote databases or service workers participate.
Never deploy this project. Localhost credentials and cookies can span ports.

## From experiments/passkey-pilot

Use Node 24, npm and installed Microsoft Edge. Start with free ports 8795 and 8796.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run migrate
npm.cmd test
```

Build generates Wrangler types, checks TypeScript and bundles Preact. The first
migration came from the pinned Better Auth migration API against empty in-memory
SQLite. Only use generate.mjs in a scratch copy for comparison. The second adds
credential uniqueness and a practice record keyed by the server session user.
Apply migrations only through the local script. Tests use fresh D1 state under
.wrangler/tests and virtual authenticators. Stop any manual pilot before testing.

## Manual Windows Hello check

1. Run `npm.cmd run inbox` and leave it running. It creates an exclusive ignored
   .dev.vars with random per-run values. In another terminal run `npm.cmd run dev`.
2. Open http://localhost:8795 in a dedicated profile. Choose Alice, send a
   local code, open .pilot-inbox/alice.txt privately and enter it within two minutes.
   Never share codes or secrets. Three failed attempts end a code's usability.
3. Select Add Passkey. Use a test authenticator. Sign out, reload and choose
   Sign In With Passkey. Check Alice's record. Repeat with Bob and his inbox file.
   Check cancellation and confirm signing out clears the displayed record.
4. Stop Wrangler first and then the inbox with Ctrl+C. Normal inbox shutdown
   removes generated secrets and codes. After a crash, remove only stale pilot
   files you have confirmed were generated here before restarting.
   Remove test credentials from the authenticator when finished.

## Boundaries and rollback

The fixed loopback rate-limit bucket is shared across both accounts. Wait a minute
after throttling. The local HTTP environment cannot validate hosted secure cookies,
Cloudflare source addresses or mobile HTTPS. Never expose these ports over LAN.
The test inbox uses temporary plaintext local files. Local D1 and test runs persist
under ignored .wrangler state. Stop both processes and leave that state isolated
for rollback. No existing application depends on this directory.

The pilot has no credential management UI, recovery, profile linking or sync.
The manual Windows walkthrough succeeded. Mobile devices and hosted security
controls still need separate validation. See docs/23 in the repository for evidence.
