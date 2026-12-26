# Deployment and recovery plan

No deployment authorized in M0. Future free development profile uses a compatible Node LTS application, persistent local SQLite and private blob directories outside the web root, isolated Python worker and local mail capture. No paid API, GPU or public bucket required. Before provisioning, approve dependency pins and signed or checksum-verified artifacts.

## Release sequence

- Build minimal non-root Docker-compatible images with separate lockfiles, SBOM, vulnerability checks and explicit architecture support. Keep secrets outside images. Mount dedicated durable data volumes. Deny worker egress and host socket access. Use synthetic smoke data in a separate staging tenant.
- Terminate TLS at a reverse proxy. Restrict ingress to the app. Configure trusted origins, secure cookies, scoped storage credentials and SMTP TLS. Use generic notification content. Allow outbound calls only to approved destinations. Rotate keys and verify sender configuration.
- Check liveness independently of readiness. Readiness checks schema compatibility, scoped database reads, storage access and queue health. Monitor oldest job, lease failures, scan freshness, disk, error rates, authorization anomalies and backup age. Pause affected writes or uploads on unsafe failures.
- Before migrations capture a restorable backup. Apply backward-compatible expansions, deploy, verify tenant boundaries and a synthetic document round trip, then retire old columns only after rollback window. Roll back image on failure. For incompatible data changes freeze writes and reconcile before restoring.

## PostgreSQL transition

SQLite uses one durable local host, never a shared network file. Before horizontal scaling rehearse a consistent export. Drain jobs and stop writes, capture final database and blob inventory, migrate schema and load parents before children preserving IDs, decimal precision, timestamps and sequences. Enable forced row policies. Compare counts by tenant, foreign keys, audit order, hashes and representative queries. Switch one writer only after isolation tests. Keep old store read-only. Before new writes a failed cutover can revert directly. Afterwards reconcile accepted writes before fallback. Scale stateless nodes and worker pools against shared private storage.

## Backup and restoration

Proposed daily encrypted consistent database snapshots using SQLite online backup or PostgreSQL base backups with archived WAL. Capture immutable blob versions, templates, audit checkpoints, migration version and checksummed inventory at the same logical cutoff. Pin referenced objects through backup completion. Keep a segregated immutable copy in an approved region and separately escrow keys. Proposed 30-day rolling retention subject to legal holds and owner policy. Alert before exceeding N03.

Quarterly and before major changes restore into isolated infrastructure with mail, connectors and dispatch disabled. Verify keys, hashes, schema, tenant counts, grants and issued PDF retrieval. Reconcile jobs, reservations and external receipts, invalidate sessions and stale invitations, and replay post-snapshot revocations before reopening. Record recovery time and loss against N03. Require operator and owner signoff before traffic switch. Investigate any missing object or mismatched audit checkpoint.
