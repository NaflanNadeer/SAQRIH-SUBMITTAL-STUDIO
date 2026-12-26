# Saqrih Submittal Studio | Release assessment

**Local evaluation only. Commercial release is blocked.** Use synthetic records throughout. The [operator guide](../../README.md) covers installation, MFA enrollment, host utilities and recovery.

The local build connects tenant-specific project and product records to quarantined originals, extraction, source references, technical comparison, review, PDF assembly and issue history. It includes English and Arabic screens, invitations, scoped contributions, site requests, BOQ import and handover tools. SQLite stores local records. Host operators run scanning, processing and rendering separately from the restricted web container.

## Milestone decisions

Each linked report records scope and limitations. A local pass applies only to the scenarios in its report.

| Report | Scope | Result |
|---|---|---|
| [M0](M0.md) | Planning and architecture | Documented |
| [M1](M1.md) | Authentication and multi-tenancy | PASS |
| [M2](M2.md) | Projects and business contacts | PASS |
| [M3](M3.md) | Product and manufacturer catalogue | PASS |
| [M4](M4.md) | Secure document library | PARTIAL |
| [M5](M5.md) | Document processing | PASS |
| [M6](M6.md) | Cited extraction | PARTIAL |
| [M7](M7.md) | Deterministic comparison | PASS |
| [M8](M8.md) | Register and PDF assembly | PASS |
| [M9](M9.md) | Technical review and release | PARTIAL |
| [M10](M10.md) | Consultant decisions and revisions | PARTIAL |
| [M11](M11.md) | Reports and monitoring | PARTIAL |
| [M12](M12.md) | Subscription administration | PARTIAL |
| [M13](M13.md) | Commercial MVP review | FAIL |
| [M14](M14.md) | BOQ and advanced imports | PARTIAL |
| [M15](M15.md) | Site requests | PARTIAL |
| [M16](M16.md) | Document intelligence | PARTIAL |
| [M17](M17.md) | Supplier contributions | PASS |
| [M18](M18.md) | Handover and O&M | PARTIAL |
| [M19](M19.md) | Saqrih exchange | PARTIAL |
| [M20](M20.md) | Commercial readiness | FAIL |

## Latest changes

- The register ties each permanent manager response to a consultant decision. An unanswered objection blocks the next revision. Outstanding reviews block handover. Older invitations cannot authorize access or decisions once superseded.
- Local encrypted recovery archives include document integrity checks and session revocation. The restore command refuses existing outputs. Key custody, backup scheduling and off-site retention remain open.

- The host runner supports one cycle, five-minute scheduling and health checks. An overlapping watcher exited with code 75. The scanner failed closed while the other stages completed. No permanent service is installed.
- The subscription CLI checks the expected plan revision and current usage before changing caps. The show command includes the last 20 revisions. See the revised operator command before updating existing plans.
- BOQ imports support a selectable description, quantity and unit mapping across worksheets. The server validates mapped cells again at import and records the columns in the audit log.

## Evidence from synthetic runs

- TypeScript checks, Next.js production builds and npm audit passed. The audit found no known npm vulnerabilities in the installed dependency tree.
- npm run e2e passed all five Chromium tests, including quarantine, replacement, Arabic layout and invitation boundaries. The same-origin referrer policy preserves the origin for form submissions while suppressing cross-site referrers.
- SAQ_DOCKER_TEST=1 npm test passed 31 tests. Downstream tests used isolated synthetic clean records. They do not establish that live uploads can be safely released.
- python3 tests/validate_worker.py -v passed three fixtures covering Word, worksheet formula suppression and mixed English/Arabic OCR. These samples cannot establish accuracy on customer material.
- Local schema migration tests covered versions 1 through 7 to version 8 and reopening. A populated synthetic recovery drill verified SQLite integrity, foreign keys, file hashes and access revocation in the restored copy.
- A loopback benchmark of 100 requests with concurrency 25 and 10,000 register entries recorded 692 ms at p95. This single-session trial predates final MFA hardening and does not establish capacity for multiple companies.
- The container smoke test checked MFA login, session persistence after restart, non-root operation and filesystem isolation.

## Release work in priority order

1. Apply the pending environment network draft for database.clamav.net and current.cvd.clamav.net. Refresh and verify ClamAV signatures. The available database 28210 exceeded the 72-hour limit. Repeat safe-file release, tenant-scoped download, malware fixture rejection and outage tests. Keep quarantine enforced.
2. Finish partial workflows against approved acceptance examples. Prioritize cited extraction quality, revision and consultant controls, subscription operations and reporting. Validate bilingual imports and O&M output. The exchange feature provides an opt-in metadata export only.
3. Install the tested host runner under persistent supervision and establish alert delivery, protected backups and key recovery, staging infrastructure, HTTPS and load tests across tenants. Arrange independent security, accessibility, legal and data residency reviews and business acceptance before revisiting M13 and M20.

The checkout remains on branch work with application files uncommitted. No remote publication or production rollout was performed. The source package excludes local credentials, databases, installed dependencies and generated builds.
