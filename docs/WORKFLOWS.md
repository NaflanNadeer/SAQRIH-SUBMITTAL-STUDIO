# Review and delivery workflows

## Internal control

1. A controller opens a numbered register entry, selects the project policy, discipline, responsible engineer, deadline and consultant. Record project-local numbering series and reserve unique numbers transactionally. Retain voids with reasons.
2. Engineers link verified sources and compare requirements. A controller assembles a draft and resolves missing sections. The system freezes a preview per [assembly rules](DOCUMENT_PROCESSING.md). Show unresolved evidence and deviations prominently.
3. Draft → in review requires complete mandatory evidence. An independent technical reviewer returns with reasons or signs the manifest digest after inspecting sources, deviations and exact PDF. No author or preparer may sign their work. A mismatch requires a documented authorized deviation under project policy or return for correction.
4. Reviewed → issued requires a distinct release officer, current authority, unchanged digest, valid review and rechecked evidence. Lock revision and verify expected state. Record issue, audit and outbox together. A concurrent second action returns the existing result or a conflict. Any edits require another snapshot and review.
5. Controller sends the exact issue via a recipient-specific transmittal. Track queued, sent, failed and acknowledged separately. Withdrawal records reason, revokes online grants and triggers notices. Preserve history even after failed delivery.

## External review

Controller nominates a named consultant and permissions for one issue. Send a random, single-use, short-lived invitation, store only its digest and bind redemption to verified recipient identity. Require MFA for decisions. Exchange for a separate expiring session, strip token from URL and suppress referrers. Check revocation, expiry, tenant, project, issue, recipient and capability on every request. No directory search, sibling revisions or evidence access beyond the authorized package.

Comments anchor to issue digest and page. Authorized consultants choose a versioned project label mapped to accepted, accepted with comments, revise and resubmit or rejected. Record signed-in actor, timestamp, conditions and immutable response. A correction appends a superseding decision. Conflicting reviewers require a designated lead response. No automatic internal release follows.

Resubmission creates a child revision with carried comment IDs, responses, changed pages and fresh signoff. Preserve rejected and accepted versions. Supplier invitations are upload-only for one request and expire independently. Later handover selects approved issues by system, lists omissions and repeats the same review and release controls.
