# Verification plan

Each milestone requires separate authorization, reproducible fixtures, recorded environment and versions, executed counts, failures, skipped cases, residual risks and owner review. M0 validates documentation only. Later CI should reject missing suites and unexpected skips.

|Level|Coverage and failure oracle|
|---|---|
|Vitest and strict type checks|Validate API schemas, role combinations, quota races, state transitions, unit conversions and Arabic formatting. Mutation of a boundary must break a test.|
|Database integration|Run migrations on fresh and prior snapshots. Attempt wrong-parent inserts, duplicate numbers and simultaneous issuance. Assert single issue and no orphan outbox entries. Repeat on each supported engine.|
|pytest worker|Use synthetic fixtures for corrupt PDFs, oversized images, nested archives, malicious links and OCR failures. Verify containment, cleanup, cancellation and no network access.|
|Contract and fault injection|Kill workers after staging and before commit. Replay leases and notifications. Check one visible artifact, one charge and recoverable delivery.|
|Playwright|Exercise company switch through project, evidence, review, release, external response and resubmission with separate actors in both locales. Compare archived hashes and screenshots.|
|Security|For every endpoint and job test unauthenticated, wrong tenant, sibling project, revoked user, guessed ID and expired grant. Check bodies, counts, cache, audit and storage side effects.|
|Operational|Measure N02 under contention, exhaust quotas, restore backups and compare manifest digests. Verify accessibility manually and with automated checks.|

Run tests in an allowlisted environment without real OpenAI keys or outbound provider access. Mock AI, SMTP and storage failure modes. Use synthetic identities and documents only. Apply [AI gates](AI_EVALUATION_STRATEGY.md) independently of UI success. Before commercial release require dependency and license inventory, security assessment, accessibility review, rollback drill and no unresolved critical defects.
