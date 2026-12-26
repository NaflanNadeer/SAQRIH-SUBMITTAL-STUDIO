# Private documents and processing

## Ingestion

1. Authorize destination and reserve capacity. Stream into non-public quarantine under a generated key with exclusive create. Compute SHA-256 and byte count server-side. Store original name as escaped metadata only. Never follow client paths, symlinks or URLs.
2. Proposed pilot caps per file are 50 MiB, 300 pages, 200 MiB expanded content, 5,000 archive entries and 25 megapixels per raster page. Bound spreadsheet cells, recursion, compression ratio and total decoded pixels before allocation. Reject unsupported, encrypted, macro-enabled, embedded executable and ambiguous formats. Verify extension, MIME, signatures and internal structure in isolation. Start with PDF including scans, DOCX and XLSX. Legacy formats require separate evaluation.
3. Record immutable original and scan events. Malware scan with current signatures in isolation. Pending, stale scanner, scan failure or suspicious content blocks viewing, parsing and sharing. Restrict rejected bytes per approved quarantine policy. Never silently replace an original. Rescan on updated threat intelligence.
4. Process clean bytes in disposable non-root sandboxes with read-only image, ephemeral bounded scratch, no network, dropped capabilities, syscall restrictions, process limits and hard CPU, memory and wall deadlines. Start evaluation at 2 cores, 4 GiB and five minutes per job. Kill the process tree and discard partial output on timeout. Disable macros, formula execution, external references and active PDF actions.
5. Validate output schema, size, page mapping and digest independently. Render inert previews on an isolated origin. Serve authorized originals as attachments with nosniff. Recompute digest before use and release. Quarantine mismatches. Local and S3 adapters must support private create-only writes, verified reads and policy-controlled retention.

## Durable work

Use queued → leased → running → succeeded, retry-wait, failed or cancelled. Key by tenant, scope, immutable version, operation, options and toolchain digest. Reauthorize at dispatch. Claim atomically by conditional update and increment lease epoch. Heartbeats extend the lease. A watchdog recovers expired leases. Reject stale epochs and duplicate completion. Broker grants exactly one input and bounded output. Stage artifacts privately and atomically publish references with job completion and outbox records.

Retry transient infrastructure errors up to three attempts with exponential backoff and jitter. Invalid content and policy failures require intervention. Cancellation blocks publication, terminates work and releases reservations. Retain sanitized attempt history and allow audited requeue after correction. Sweep unreferenced staging objects after a recovery window. Use tenant-fair scheduling. Reconcile uncertain external delivery before resending.

## Provenance and assembly

A new upload creates a new sequence even if revision labels repeat. Link original hash → version → toolchain-tagged rendition → page and bounding box → quoted clause or table cells → fact → verification → comparison → manifest. For reflowable formats preserve paragraph/table anchors or sheet and range plus a frozen paginated rendition and page mapping. Never invent an original page number.

Freeze input versions, order, ranges, template and font digests, translated labels, numbering, timestamp, evidence references and comparison rules before rendering. Embed licensed Arabic fonts, shape text, generate contents and bookmarks, then verify page counts, order, clipping, text direction and absence of active content. Keep signed originals separately since merging can invalidate signatures. Preserve exact rendered PDF, output hash and canonical manifest digest. Review these exact bytes. Issue by reference after verification. Corrections always produce a new revision.
