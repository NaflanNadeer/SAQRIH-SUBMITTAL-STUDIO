# ADR 003 | Trust and historical integrity

Proposed. Use shared tenant-keyed tables with composite references and explicit project grants. Separate databases improve physical segregation but complicate operations and recovery. Revisit for contractual isolation. Local private storage keeps development free. A compatible S3 gateway must pass versioning, conditional create and retention tests before adoption.

Store exact issued bytes and immutable manifests. Re-rendering from live templates risks changing historical output. Accept storage overhead, use content hashes for integrity and require human signoff on each new digest. Keep AI advisory. Reject model-generated pass/fail decisions because the same inputs must produce reproducible technical results.
