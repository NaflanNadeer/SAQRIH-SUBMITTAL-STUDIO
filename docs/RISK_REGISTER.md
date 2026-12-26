# Risk register and decisions

All risks open at M0. Likelihood and impact are qualitative planning estimates. Gate means resolve or explicitly defer the affected capability before that milestone.

|Risk|Likelihood / impact|Trigger and response|Accountable role / gate|
|---|---|---|---|
|Tenant disclosure|Medium / critical|Unexpected scoped result stops release and triggers incident review|Security / M1|
|Single-owner escalation|Medium / high|Privileged self-grant attempt requires controlled bootstrap and recovery|Identity lead / M1|
|SQLite contention|Medium / high|Persistent lock waits or N02 miss triggers PostgreSQL rehearsal|Operations / M2|
|File exploitation or data loss|High / critical|Scanner outage, sandbox failure or hash drift blocks access and requires recovery test|Security / M4|
|Model or font licensing|Medium / high|Missing commercial redistribution rights block artifact adoption|Legal / before adoption|
|Arabic OCR errors|High / high|Failed language stratum routes to manual verification|Engineering / M6|
|Incorrect technical match|Medium / critical|False match disables affected rule and requires impact review|Technical lead / M7|
|Historical drift|Medium / critical|Digest mismatch freezes issuance and triggers backup comparison|Delivery lead / M8|
|Unauthorized recipient|Medium / high|Leaked grant prompts revocation and notification review|Security / M10|
|Residency or retention conflict|Medium / critical|Unapproved region or unresolved deletion obligation blocks live data transfer|Owner and counsel / before live use|
|Quota or cost overrun|Medium / high|Reservation imbalance suspends metered work pending reconciliation|Commercial lead / M12|
|Recovery failure|Medium / critical|Missed restoration target blocks launch pending successful drill|Operations / M13|

## Owner decisions

- Before M1 authorize scope, dependency installation and initialization separately. Choose supported runtime versions, bootstrap owner verification, MFA policy, recovery and role separation for small companies.
- Before ingestion approve storage region, retention, deletion and legal holds, backup objectives, formats, limits, scanning tools and licenses. Seek qualified review of Qatar and later market obligations.
- Before extraction approve languages, rights-cleared evaluation data, minimum sample sizes, thresholds, model licenses and any third-party processing terms. Default to no external AI transfer.
- Before issuance approve numbering, bilingual templates, permitted deviations, signature requirements, consultant authority and transmittal evidence.
- Before commercialization approve plan limits, grace periods, support responsibilities, load targets, billing approach and release criteria. Authorize each external integration separately.
