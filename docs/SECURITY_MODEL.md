# Security and threat model

Protect tenant data, technical decisions, original bytes, identity and availability. Trust boundaries separate public clients, authenticated application, private data plane, untrusted parsers, email recipients, model providers and platform operations. Assume compromised accounts, hostile tenants, malicious suppliers and replayed requests.

## Authorization algorithm

1. Verify opaque high-entropy session against a server-side digest. Use Secure, HttpOnly, SameSite cookies, CSRF token and origin checks for mutations. Rotate on login and privilege changes. Enforce idle and absolute expiry. Hash passwords with calibrated Argon2id, throttle login/reset, use expiring single-use reset tokens and require MFA for privileged actions.
2. Resolve active tenant from verified session and reload membership, suspension, authorization epoch and [capability](PERMISSIONS_MATRIX.md). Invalidate sessions on revocation. External identities use a separate audience and grant path.
3. Query by tenant, permitted project and resource in one scoped operation. Check parent relationships, classification, action, state and actor conflicts. Reject mismatches without revealing existence. Entitlements can narrow access only. Recheck at mutation commit, job result acceptance, export delivery and each download.
4. Apply the same scope before counts, full-text or vector retrieval, notifications and pagination. Partition caches by tenant, project, actor rights and version. Reauthorize hits. PostgreSQL adds forced row policies with transaction-local context and non-bypass roles. SQLite requires scoped repositories and negative tests.
5. Record actor, scope, target, action, timestamp, outcome and request ID for access denials, grants, downloads, processing, decisions, exports and configuration. Log failed attempts outside rolled-back transactions. Restrict append-only audit access, ship integrity checkpoints off-host and exclude tokens, document text and secrets.

|Threat|Control and verification|Residual response|
|---|---|---|
|Forged IDs or stale roles|Composite keys, scoped queries, two-tenant replay suite|Revoke sessions and investigate access logs|
|Session theft or forged release|MFA, CSRF checks, digest binding and distinct actors. Replay stale approval|Freeze issue path and notify affected owners|
|Hostile uploads and parser escape|Quarantine, sandbox, no egress, quotas. Exercise malformed and oversized fixtures|Kill worker, isolate artifact and patch image|
|Script or query injection|Encode output, strict CSP, parameterized SQL, inert previews and spreadsheet formula escaping. Test stored payloads|Disable affected renderer|
|Prompt injection or provider leakage|No model tools, scoped evidence and egress allowlist. Test hostile clauses|Disable provider and audit transfers|
|Leaked links and insider access|Named recipients, short expiry, audited downloads and no standing operator data access|Revoke grants. Downloaded copies cannot be recalled|
|Tampering or ransomware|Hash checks, separate backup credentials and restore drills|Freeze release and reconcile history|
|Resource exhaustion|Per-tenant concurrency, storage and request limits. Saturate one tenant in tests|Throttle and isolate queues|

Use TLS, encrypted disks/object storage and separate managed keys with rotation. Review access periodically. Require documented emergency authorization, bounded duration and owner-visible audit before any exceptional support access. Establish incident notification deadlines with counsel.
