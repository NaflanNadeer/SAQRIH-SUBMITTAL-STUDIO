# Architecture and boundaries

Proposed modular monolith with one policy boundary and a separately isolated Python execution plane. Browser → TLS → Next.js server → application services → repositories and private blob gateway. A broker inside the trusted application leases work to disposable workers. Workers receive bounded inputs and return candidate artifacts through the broker. No worker database login, general storage key or release capability.

|Module|Owns writes|Consumes|
|---|---|---|
|Identity|sessions, memberships, grants|verified identity|
|Commercial|plans, subscriptions, usage ledger|metered events|
|Directory|projects, parties, assignments|memberships|
|Catalogue|categories, variants, validity records|directory, document references|
|Library|versions, hashes, access to bytes|scope, scan outcomes|
|Processing|jobs, derived renditions, candidate facts|library versions|
|Engineering|verification, comparisons, review decisions|immutable facts and rules|
|Delivery|register, manifests, release, transmittals, closeout|reviewed snapshots|
|Portals|invitations, comments, consultant decisions|issued revisions or contribution requests|
|Reporting and connectors|filtered projections, delivery receipts|authorized outbox events|

Commands enter through typed server services. Validate runtime payloads, derive scope, authorize, check expected version, write domain event, audit and outbox in one transaction. Modules reference stable IDs through contracts. Never mutate another module's tables directly. Consumers deduplicate event IDs, enforce current authorization and reconcile failed projections. Rebuild read models from retained records. Keep private responses out of shared HTTP and framework caches.

## Entitlement protocol

Resolve tenant, effective plan version, time window, feature, grant and quota before work. Deny unknown features. Atomically reserve units under a unique request ID with conditional update against used plus reserved. Settle actual usage once, release unused units on cancellation and reconcile abandoned reservations after leases expire. Limit actual work to reservation or reserve the difference first. Count retained bytes until authorized purge. A downgrade blocks excess new consumption, preserves history and permits authorized read/export during a proposed grace period. Suspension freezes writes and sharing. Define grace, legal export and closure policy before billing. Verify signed provider events and deduplicate if billing is later connected. Manual plans suffice initially.

## Decision index

- [Application and persistence](decisions/001-platform.md)
- [Processing and provider choices](decisions/002-processing.md)
- [Trust and historical integrity](decisions/003-integrity.md)

See [logical model](DATABASE_DESIGN.md) and [deployment](DEPLOYMENT_STRATEGY.md).
