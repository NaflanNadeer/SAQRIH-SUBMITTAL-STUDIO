# Logical database design

Names denote logical relations, not migrations. Global keys are opaque IDs. Every tenant relation carries T (tenant_id), primary key (T,id) and composite foreign keys (T,parent_id). Project-owned rows additionally carry P (project_id), reference Project(T,id) and expose unique (T,P,id) for all project child references. Enforce mandatory parents, restrict cascades on history and index every child reference. Scope all uniqueness below by T and by P where applicable.

## Identity and commercial

- Global User(id, normalized_email unique, credential_ref, state), Session(id, user_id, token_digest unique, active_tenant, expires, revoked), Tenant(id, state, locale, timezone), PlatformGrant(user_id, role), PlanVersion(id, plan, version unique within plan, limits, features).
- Membership(user_id, state, role, auth_epoch) unique user per tenant. Project(code unique, title, address, numbering_policy, terminology_version, unit_policy). ProjectGrant(P, membership_id, role) unique tuple. A session must reference an active membership for tenant actions.
- Subscription(plan_version_id, start, end, state) has no overlapping effective intervals. UsageBucket(metric, period, used, reserved, limit) unique metric/period. Reservation(bucket_id, request_key, amount, state) unique per bucket/key. UsageEvent(reservation_id, event_key unique, delta, timestamp) append only.

## Directory and evidence

- Party(name, address), PartyRole(party_id, type), Contact(party_id, details), ProjectParty(P, party_id, function, contact_id) map many parties to projects. Composite party/contact reference prevents mismatches.
- Category(parent_id, name), AttributeDefinition(category_id, code, revision, type, dimension, allowed_units), Product(category_id, manufacturer_party_id, model), Variant(product_id, sku unique), Supply(variant_id, supplier_party_id). Validate party role and reject category cycles.
- Document(scope, optional P, type, title) enforces exactly one project or tenant-library scope. DocumentVersion(document_id, sequence, revision_label, blob_id, digest, size, media_type, creator, created) unique document/sequence. Blob(storage_key unique, sha256, bytes, storage_version). ScanEvent(version_id, engine, outcome, at), Rendition(version_id, toolchain, blob_id, page_map), VariantDocument(variant_id, version_id, purpose), Validity(variant_id, evidence_id, kind, start, end, terms). Catalogue links only to tenant-library sources.
- ProjectSource(P, version_id, purpose) permits same-project or explicitly granted tenant-library versions only. Enforce with checked scope-specific junctions or triggers for nullable scope. Never rely on nullable composite keys alone. Downstream project evidence references ProjectSource.
- Evidence(P, source_id, rendition_id, page, clause, quote, coordinates, sheet_range, method, tool_version, digest). Fact(P, kind, attribute_revision_id, variant_id if product, operator, raw_value, raw_unit, canonical_value, canonical_unit, supersedes_id). FactEvidence(P, fact_id, evidence_id) many-to-many with at least one citation for each asserted value. Verification(P, fact_id, actor, status, reason, at). Comparison(P, requirement_id, rule_version, unit_policy_version, result, explanation), ComparisonInput(P, comparison_id, fact_id, verification_id). Store missing findings separately from asserted facts.

## Delivery and operations

- Submittal(P, number unique, owner, due, type), Revision(P, submittal_id, sequence, parent_id, lock_version) unique submittal/sequence. Transition(P, revision_id, from_state, to_state, actor, at, reason). Manifest(P, revision_id, digest, template_version, locale, output_blob_id), Item(P, manifest_id, position, source_id, page_range, comparison_id) unique position within manifest.
- Review(P, manifest_id, digest, actor, outcome, at), Issue(P, manifest_id unique, review_id, releaser, issued_at, number unique), Transmittal(P, issue_id, recipient_snapshot, number unique, sent_at, receipt). Enforce matching manifest and review via composite reference. NumberCounter(P, series, next_value) increments transactionally.
- Invitation(P, issue_id, user_id, token_digest unique, expiry, revoked), ExternalGrant(P, invitation_id, capabilities, expires), Comment(P, grant_id, issue_id, page, text, parent_id), Decision(P, grant_id, issue_id, status_version, response, at), Disposition(P, comment_id, revision_id, action). Enforce grant/issue pairing.
- Job(scope, source_version, operation, key unique, state, attempt, lease_epoch, lease_until, next_run, reservation_id), Attempt(job_id, epoch, outcome, error_code), Outbox(event_key unique, scope, payload_ref, delivery_state), Audit(actor, scope, action, target, outcome, time, correlation_id). Separate global administration audit.
- Extensions use ImportBatch → ImportRow, SiteRequest → Response, ContributionRequest → QuarantinedVersion, Closeout → IssueLink and Connector → DeliveryEvent, each scoped to its authorized project.

Use append-only grants on historical tables or SQLite update/delete guards. Keep mutable projections separate. Index register by (T,P,status,due,id), job pickup by (state,next_run,lease_until), validity by (T,end), and audits by (T,P,time). Store money in minor units with currency. Test null semantics, collation and concurrent uniqueness on both engines.
