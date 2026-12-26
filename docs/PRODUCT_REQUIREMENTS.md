# Saqrih Submittal Studio | Product requirements

M0 design baseline. All behavior is proposed. See [release gates](MILESTONE_ROADMAP.md) for delivery order. Serve Qatar construction teams first, then Gulf and international markets. Success means a reviewer can trace any issued claim to the exact source used and reconstruct what a recipient received. Exclude ERP, autonomous approvals, unrestricted chat and regulatory certification.

## Users and acceptance contracts

|ID|User outcome|Observable acceptance|
|---|---|---|
|F01|Company owners administer separate workspaces|A user in two companies switches explicitly. Revocation blocks subsequent reads, downloads and exports in the affected company only.|
|F02|Project managers register customers, consultants, suppliers and manufacturers|Multiple contacts can represent an organization on selected projects. Duplicate project codes within one tenant fail.|
|F03|Catalogue editors configure categories, attribute types, units, products and variants|Editing a variant or replacing a certificate preserves earlier datasheets, warranty terms, validity dates and source references. Unknown expiry remains unknown.|
|F04|Controllers collect private technical documents|Original PDF, Word, Excel and scanned inputs receive immutable revisions, scan status and recoverable processing history. Users can open a cited page beside the extracted field.|
|F05|Engineers analyze specifications and product evidence|Each proposed fact requires a verifiable citation and human verification. Missing and conflicting records appear in a review queue. A deterministic comparison explains each result.|
|F06|Coordinators maintain a submittal register|Filter by project, responsible person, status, due date and revision. Assemble ordered bilingual sections and attachments, preview and route for review.|
|F07|Authorized staff release packages|Technical signoff and a separate release action bind to one manifest. Every transmittal records number, recipient, date and exact issued bytes.|
|F08|Consultants respond securely|Named reviewers see only assigned revisions, annotate pages and record decisions. Resubmission carries comment dispositions and preserves all past decisions.|
|F09|Managers monitor delivery|Permission-filtered reports reconcile with register counts. Deduplicated reminders flag overdue reviews and expiring certificates. Record delivery failures.|
|F10|Platform operators manage plans|Versioned subscriptions limit seats, storage and processing. Parallel requests cannot overspend a hard quota. Platform staff cannot browse tenant evidence.|
|F11|Estimators and site teams extend registers|Preview BOQ mappings with row errors before atomic import. Link Material Approval Requests, Material Inspection Requests and Requests for Information to revisions, inspections, questions and responses.|
|F12|Partners contribute and engineers search|Invited suppliers and manufacturers submit scoped evidence to quarantine. Search returns accessible citations only and abstains when evidence is insufficient.|
|F13|Handover teams deliver closeout|Compile approved revisions, warranties and operations and maintenance manuals by system. List missing deliverables before authorized release.|
|F14|Owners connect optional products|Individually consent to scoped, audited exchange with Saqrih Compliance, Quotation Studio and SiteOps. Replaying an event creates no duplicate. Revocation stops transfer.|

## Quality targets for owner ratification

- N01 Isolation and integrity are release gates. Zero cross-scope disclosures, silent changes to issued records or automated approvals in adversarial tests.
- N02 Target p95 under 750 ms for register reads at 25 concurrent users on 10,000 rows per project, excluding file transfer. Measure against a recorded deployment profile. Long processing runs asynchronously with visible progress.
- N03 Target 99.5% monthly application availability, 24-hour maximum data loss and four-hour recovery for pilot. Prove recovery before live use.
- N04 Target WCAG 2.2 AA, English and Arabic task parity and keyboard completion of evidence review. No paid provider required for core operation.
- N05 Audit every sensitive mutation and external access. Measure citation validity, manual correction rate, time from draft to issue and overdue reviews per tenant. Establish pilot baselines before promising productivity improvements.

Commercial MVP gate is M13 for F01–F10 and N01–N05. Later releases extend through F14. Owners must approve supported formats, customer retention terms, capacity and acceptance thresholds before commitments.
