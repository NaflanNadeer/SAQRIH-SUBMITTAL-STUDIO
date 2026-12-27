# Private Vercel trial

This setup uses one dedicated Neon PostgreSQL database and one **private** Vercel Blob store. Use only synthetic identities and documents. Git-triggered deployments are disabled in vercel.json. No credentials or data are provisioned by a Git push.

## 1. Connect stores

Select the repository root and Next.js with Node 24. The validation directory contains offline worker tools. Do not import it as a web service. Keep Vercel system environment variables enabled and use Vercel Deployment Protection where available. Use one isolated preview environment. Do not grant secret access to untrusted branches or pull requests.

Under Storage, connect a new Neon database and a private Blob store to the trial environment. Check that the following server-only variables are present. Never use a NEXT_PUBLIC_ prefix. Do not share secrets in chat, screenshots or Git.

| Name | Value |
|---|---|
| DATABASE_URL | Neon pooled PostgreSQL URL with a .neon.tech hostname |
| BLOB_READ_WRITE_TOKEN | Token from the dedicated private store |
| STUDIO_STORAGE | neon |
| STUDIO_ORIGIN | Exact HTTPS trial origin without a trailing slash, including the hostname you will use in the browser |
| STUDIO_MFA_KEY_BASE64 | Base64 of a random 32-byte key. Generate once with openssl rand -base64 32 |
| STUDIO_PREVIEW_PASSWORD | Independent random password. Generate with openssl rand -hex 24 |

Use the same Neon branch and matching keys on the operator host. Keep a secure independent backup of the MFA key. Changing it without re-enrollment prevents sign-in. If the deployment URL changes, update STUDIO_ORIGIN and redeploy. Other hostnames are intentionally blocked.

## 2. Initialize from a trusted terminal

Install Node 24. Run npm ci in the checkout. Create a private file .env.trial with mode 0600 using your secret manager. Include STUDIO_STORAGE, DATABASE_URL, BLOB_READ_WRITE_TOKEN and STUDIO_MFA_KEY_BASE64 with one NAME=value per line. Node takes pre-existing environment values first, so start in a clean shell. Keep this file outside any shared or synced folder. Do not set STUDIO_DB or VERCEL locally.

Run the following in Bash for a new, empty trial.

```bash
umask 077
mkdir -p .private
node --env-file=.env.trial scripts/cloud-init.mjs
read -rsp 'Synthetic account password (15–256 characters) ' password
printf '%s' "$password" | node --env-file=.env.trial scripts/bootstrap.mjs account owner@example.test .private/trial-owner.key
unset password
node --env-file=.env.trial scripts/bootstrap.mjs company owner@example.test "Trial Company"
```

Enroll the private Base32 value in trial-owner.key in a trusted authenticator using SHA-1, six digits and a 30-second period. Protect the file and remove it after enrollment. The initialization command can be rerun. Account creation is a one-time operation.

**Optional migration** replaces the two bootstrap commands. For a trusted synthetic schema 8 database, configure the Base64 form of its existing MFA key before initialization. Stop writers, back up the source and confirm the target is a new, dedicated trial. Run `node --env-file=.env.trial scripts/cloud-import.mjs /absolute/path/to/synthetic.db`. This sends the records and files to your configured services. The importer reads the source without modifying it, refuses populated destinations, checks enrollment and file integrity, drops sessions and attempts, revokes invitations and requires fresh scans. Do not import customer data.

## 3. Test privately when ready

Create a manual **Preview** deployment only when ready. Check that the selected commit includes the trial configuration. With no configuration or a mismatched host, expect HTTP 503. With the correct host, the first login prompt uses username **preview** and STUDIO_PREVIEW_PASSWORD. The app then asks for the enrolled account, account password and authenticator code. Check the same address in a signed-out browser. Do not promote to production.

## 4. Run the document worker separately

A trusted Linux host with Bash 5, Docker, Node 24, Chromium and the validation prerequisites in the README must run the scanning, OCR and PDF tools. Install the validator image and refresh ClamAV signatures there. Keep the Docker socket outside the web app. With the operator variables exported in that shell, run `npm run operations` once, then `npm run operations -- watch` for periodic work. Use one runner per database. Run `npm run operations -- health` between cycles. Quarantine remains enforced if the worker is offline or signatures exceed 72 hours. Do not use the local SQLite archive command as a backup for cloud stores.

## Limits and verification

PostgreSQL stores one JSONB record per application row and a generation counter. Each request reconstructs a temporary SQLite workspace in memory to execute existing queries. Document operations can read the full trial file set. Private Blob stores immutable originals, assembled PDFs and manuals. The server verifies digests. No persistent Vercel filesystem is used. Concurrent updates to the same database can conflict. Reload and retry after a conflict. A failed update can leave unreferenced private objects. Reconcile these before deleting anything.

Keep the whole trial below 10,000 rows including audit records, 8 MiB of serialized metadata and 32 MiB of documents. Uploads are limited to 4 MiB each. Use a small, single-operator dataset. This design needs a native asynchronous query layer, scoped file retrieval, managed backups and load testing before commercial use.

For a disposable empty PostgreSQL instance at 127.0.0.1 only, run `node scripts/cloud-check.mjs` with DATABASE_URL set to its connection string. This test uses simulated file storage. Live Neon, Vercel Blob and hosted deployment checks require connected accounts.
