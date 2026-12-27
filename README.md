# Saqrih Submittal Studio

For a private Vercel trial, follow the [Neon and private Blob guide](docs/VERCEL.md). Git-triggered deployments are disabled.

Local evaluation only. Use synthetic identities and documents. See the [release status](docs/milestones/STATUS.md) and [container setup](#local-web-container). Node 24.22.3 and npm 11 were tested. Run `npm ci` then `npm run dev -- -H 127.0.0.1`. Open localhost on port 3000. Use the exact browser origin configured by STUDIO_ORIGIN (default http://localhost:3000). HTTP actions are restricted to loopback origins. Nonlocal operation requires HTTPS and a separate security review.

## Local provisioning

Use a trusted Bash terminal outside logs and screen sharing. No public signup or default credentials. The operator verifies identity and company authority before assigning access. Keep the default database in .private or set STUDIO_DB to a file inside another private directory for all commands. Use a fresh path for each enrollment file.

```bash
umask 077
mkdir -p .private
read -rsp 'Synthetic password (15–256 characters) ' password
printf '%s' "$password" | npm run bootstrap -- account owner@example.test .private/owner.key
unset password
npm run bootstrap -- company owner@example.test "Sample Company"
```

Import the private file's Base32 value into a trusted authenticator as a six-digit SHA-1 TOTP with a 30-second period. Protect the enrollment file and remove it securely after enrollment. Never send secrets through chat. Sign in with email, password and a fresh code. The first active company sorts alphabetically. Codes cannot be reused. Six attempts per normalized email are allowed in a 15-minute window.

Repeat the account step with a different email and key file. Use `npm run bootstrap -- member member@example.test "Sample Company"` to add that account. Use company with a new company name to bootstrap a separate owner membership. Owners can revoke ordinary members in their active workspace. Revocation cannot be reversed in this prototype. Sessions expire after 30 minutes idle or eight hours total.

## Verification

Run npm run typecheck, npm test, npm run build, then npm run e2e. Playwright starts an isolated loopback production server on port 3217 with synthetic data. It uses system Chromium when available or a Playwright-installed Chromium. Never point STUDIO_E2E_PATH at an existing database. See [M1 review](docs/milestones/M1.md) for limitations.

## M2 projects and business contacts

Back up the database before starting an existing installation. Opening the database applies the version 2 migration automatically. Sign in, select Projects and choose New project as a company owner. Select the initial manager explicitly, including when assigning yourself. Enter a unique code of 1–32 ASCII letters, digits, underscores or hyphens starting with a letter or digit. Codes and numbering prefixes are uppercased. A blank prefix defaults to the code. The prefix is configuration for future numbering, with no document issuance in M2.

Use Project access to assign managers or readers. Managers can edit addresses and add, change or remove project contacts. Each contact needs an organization, person and either email or phone. An exact organization name can be reused within a company. Contact details are project-specific. Removing a contact removes that entry from the project. Owners without an assignment see the project index and access settings only. Switch languages or companies from Workspace.

## M3 product catalogue

Back up existing databases before first use. The application upgrades schemas 1 and 2 to version 3 on open. From Workspace choose Catalogue. The company owner opens Catalogue editors and grants an active member access, including themselves if needed. Project assignments do not grant catalogue permissions.

1. Add a category. Define text attributes or select a measurement dimension and at least one allowed unit. Opening an existing definition and saving creates a new rule revision.
2. Add a manufacturer and model together under the category. Search by either name. Exact organization names reuse a company party without exposing its project contacts.
3. Open a model, add a unique SKU and enter supplier names one per line. Use a decimal point or Arabic decimal separator, without grouping. Choose a permitted unit for every populated numeric field. Blank values stay missing.
4. Open New revision to change a variant. Re-enter fields whose rules changed. Earlier revisions preserve their own values, units, allowed choices and suppliers. A stale save is rejected. Review the latest data before retrying.

Treat these manual records as unverified. There is no automatic unit conversion, technical assessment or document evidence in M3. Category names, manufacturer/model identities and SKU keys are fixed once created. Use synthetic data only.

## M4 private library

Use synthetic data only. Back up SQLite before opening the app. Schema 4 stores private originals and metadata in the same database. Keep the database and backups outside public paths and restrict filesystem access. Select Documents from the workspace. Project managers may upload to their projects and project readers can download cleared versions. Catalogue editors may attach an original to an exact SKU revision. Supply a single-extension filename and matching MIME type. Maximum 10 MiB per upload. Each replacement gets an independent scan and independent validity fields. Blank expiry stays unknown. Terms and dates are manual, with inclusive expiry in Asia/Qatar.

### Local scanning operator

Run these commands from the checkout on a trusted development host with Docker and Python 3 pip. Use the same private STUDIO_DB as the application. Do not give the web process Docker access. Use separate OS identities in deployment. The local scripts assume a trusted Docker daemon, trusted local images and a dedicated signature volume.

```sh
docker pull clamav/clamav:stable
sh scripts/build-validator.sh
sh scripts/update-signatures.sh
npm run scan
```

The updater has network access only for signature retrieval and mounts no documents. It requires HTTPS to database.clamav.net and uses current.cvd.clamav.net for DNS version checks. Run it daily and verify success. The scanner reads the saq-m4-signatures volume read-only. Each invocation processes up to 25 pending, expired or retryable versions. Run again for further batches. Exit 2 flags operational errors or stale signatures. Reload Documents to check individual outcomes. Only a clean scan using signatures less than 72 hours old followed by a successful structural check permits download. Clearance expires 72 hours after signature publication. Failed, stale or missing checks block access. Infected, malformed and hash-mismatched versions stay held. Upload a corrected version instead of editing history.

The isolated validator uses hash-pinned pypdf and defusedxml wheels. It permits a conservative subset of PDF, DOCX and XLSX. Examples of rejected content include encrypted PDFs, some interactive forms, external Office relationships and embedded objects. It does not render, execute formulas, extract evidence or certify safety. See docs/milestones/M4.md for operational limits.

## Studio workflow and operator guide

Local development on Linux x86-64 uses Node 24, Chromium, Docker and a Python pip client. Run npm ci from the checkout, then rebuild the isolated image with sh scripts/build-validator.sh. The image now includes native extraction, Tesseract English and Arabic OCR, and PDF assembly. Follow the M4 signature update instructions before using documents. Do not run production data on this prototype.

1. Start the local web process with npm run dev -- -H 127.0.0.1 and use the configured STUDIO_ORIGIN. Use three distinct synthetic internal accounts. In Projects, assign the preparer as manager and the other two as readers. An owner assigned to the project selects Studio → Access to designate the technical reviewer and release officer. Owners cannot assign these duties to themselves.
2. Use Documents to upload project specifications and product datasheets. An editor who also manages the project can share a cleared catalogue version with the project in Studio → Evidence. Project access does not grant access to the rest of the company catalogue.
3. Run npm run scan as a trusted local operator. Only current, cleared originals appear in Evidence. Click Extract text, then run npm run worker. Each invocation processes up to 25 attempts. Run it again after backoff for transient failures. Extraction runs in offline Docker containers. Leases expire after two minutes. Cancelling prevents a late result from being saved.
4. Open the page, paragraph or worksheet row. Search within that source. Select a proposed numeric field or enter one manually. Use the exact source quote including the value and unit. Use a consistent attribute name across sources and a precise product identifier. An independent reviewer must check each claim against the original. Empty, contradictory and unverified evidence cannot establish a match. Manual checks remain essential for qualifiers and completeness.
5. Under Comparison choose a product, enter a title, select current cleared PDF versions including all evidence and specify their order. Freeze the manifest. Run npm run render to create the bilingual PDF. Review the frozen bytes before signing. A separate release officer can authorize release with notes. The register supports filtering, CSV export for managers and child revisions. An invalidated snapshot is retained and can no longer be released.
6. A manager can issue an in-app transmittal to a separately provisioned, MFA-authenticated account in another company. The recipient opens Invitations, downloads the PDF, and records a final decision. The named invitation expires after seven days or on revocation or response. No email is sent. Supplier requests under Access grant one upload to quarantine only.
7. Run npm run monitor daily for project expiry reminders. Overview counts reflect current cleared records. For BOQ upload a workbook with row 1 headers and columns A description, B positive quantity and C unit by default. For a different layout, enter three distinct letters or column codes in description, quantity and unit order (for example E,F,G). Select Update preview and verify the mapping shown on the import button. Check every sheet in Evidence before importing. Formula-derived quantities are rejected. Site requests can reference a submission revision.
8. Select accepted revisions in Handover and run npm run render to assemble an internal O&M draft. Review missing assets manually. In Access, owners may enable individual local JSON metadata exports, prepare released revision events and download them. These files contain no document bytes. No external endpoint is contacted.

### Local operations

- Inspect current usage, caps and the last 20 changes with `npm run plan -- "Sample Company" show`. Use `npm run plan -- "Sample Company" 25 536870912 10 0` for seat, stored byte and active extraction caps. Replace the last argument with the current revision. Zero applies before the first plan change. A stale revision or a cap below usage blocks the change. This is a trusted operator command. It does not activate billing.
- Use npm run recovery -- /private/existing/directory on an offline trusted host. The command creates a separate sensitive SQLite copy, checks integrity and object hashes and invalidates live access in the copy. It does not replace the running database or provide encrypted off-site backup.
- Run npm run typecheck, SAQ_DOCKER_TEST=1 npm test, npm run build and npm run e2e. The Docker test uses isolated synthetic fixtures and explicit simulated scan verdicts. No scanner exception exists in the web upload route. npm run benchmark uses loopback port 35417 with a separate synthetic database. The browser suite uses port 3217.
- Review docs/milestones/STATUS.md before considering any release. The project is not approved for production.

## Local web container

The Compose profile was tested on Linux x86-64 with a host account using UID 1000. Docker must be able to read the checkout bind mounts. Use a private terminal and synthetic users. Run from the checkout with Node 24, npm, Docker Compose and Python pip installed.

```sh
umask 077
mkdir -p .private/runtime
export STUDIO_DB="$PWD/.private/runtime/studio.db"
npm ci
npm run key
STUDIO_CONTAINER=1 npm run build
docker compose up -d --build
```

The web process listens on host loopback port 3000. Use the localhost origin specified in compose.yaml. The application runs without the Docker socket. Run operator commands, including bootstrap, scan, worker, monitor and render, on the trusted host with the same STUDIO_DB setting. Follow the local provisioning steps above to create an owner. The default non-container workflow uses a different SQLite file. Do not copy a running SQLite database by hand. Run npm run build without STUDIO_CONTAINER before using the standard Playwright server or npm run benchmark.

The CLI creates a mode-0600 AES-256-GCM enrollment key in .private/mfa.key. The container receives only this file read-only and the runtime directory read-write. Keep the key backed up separately in a secure location. Never put the key in the source archive, database, build output or logs. Loss of the key prevents login. Existing unencrypted development accounts require an offline backup and npm run key -- migrate before login. Migration invalidates affected sessions. Legacy backups may still contain unencrypted enrollment data. The standalone build is for local testing only. Use a managed secret store and a reviewed recovery process before any production use.

Run node scripts/container-smoke.mjs with the local image built and port 35429 free to verify synthetic MFA sign-in across a container restart. Use python3 tests/validate_worker.py for the offline tests with Pillow, DejaVu Sans, Arabic shaping support and the built validator image. OCR output depends on fonts and rendering. It is unverified until manually checked.

## Scheduled operations on Linux

Use Bash 5, flock, Node 24, Docker and the scanner, validation and Chromium prerequisites above. Keep the runner on the trusted host. With STUDIO_DB exported to the absolute path of the existing database, run the following commands as the host operator.

- `npm run operations` runs monitor, scan, worker and render sequentially once.
- `npm run operations -- watch` repeats the cycle five minutes after each completion. Stop it with Ctrl+C. Use a service manager for persistent operation. Duplicate watchers and overlapping cycles exit with 75. Use one checkout per deployment and avoid parallel manual jobs.
- `npm run operations -- health` checks stage exit codes and timestamps in .private/operations. It returns 1 for missing, failed or older than 30 minutes and 75 while the cycle owns the lock. Retry after a busy cycle. Stage output is suppressed. Run an individual command in a private terminal to investigate failures.

The runner does not update signatures. Run the separate updater on an approved network. Scanner exit 2 requires investigation. A successful worker or render run indicates that its command completed, even if no items were eligible. No operating system service or external alerts are installed automatically.

## Consultant decisions and revisions

Managers record a permanent response in Register for each consultant comment, request for revision or rejection. Record the corrective action and evidence reference. Once every objection has a response, prepare the next revision under Comparison. The previous decision remains on the original packet. A response never grants acceptance. Creating the new revision closes outstanding invitations on the old packet. Reissue the new PDF through technical review and release.

A pending invitation blocks handover even if another consultant accepted. Explicitly revoke invitations that are no longer required, including expired ones. A previously generated manual becomes unavailable when its eligibility changes. Downloaded copies cannot be recalled. Responses are internal and require separate communication to the consultant.

## Encrypted recovery archives

Use a private Linux terminal and encrypted local storage with hard-link support. The examples assume the local container database. Use a fresh output file every time. Generate the archive key once, keep it separately from archives and protect the MFA key independently. Both keys are needed to resume normal service. Do not send either through chat.

```sh
umask 077
mkdir -p .private/backups
npm run archive -- key .private/backup.key
npm run archive -- save .private/backup.key .private/runtime/studio.db .private/backups/example.saq
mkdir -m 700 .private/drill
npm run archive -- restore .private/backup.key .private/backups/example.saq .private/drill/restored.db
```

The tool takes a SQLite snapshot, checks integrity, foreign keys and stored document hashes, then revokes sessions and invitations in the copy. It uses AES-256-GCM with a fresh random nonce. Restore authenticates the archive before opening SQLite and publishes only a verified copy. Always restore into a new private directory to avoid unrelated SQLite sidecar files. Validate the copy offline before switching services. Original files remain untouched. Temporary plaintext snapshots exist under the output directory during operation. Inspect for leftover .saq- directories after crashes. The example is a local drill. Off-site retention, managed key custody and scheduled disaster recovery exercises remain deployment tasks.
