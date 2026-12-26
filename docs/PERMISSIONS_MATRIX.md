# Proposed permission matrix

Each cell grants only listed actions. A dash denies. Project columns require explicit assignment, including for company administrators. Combine active roles within one scope subject to separation of duties. Company roles do not imply project roles.

|Role|Administration|Project and directory|Catalogue and files|Engineering|Delivery|Portal|
|---|---|---|---|---|---|---|
|Platform operator|plans, suspend tenant|–|–|–|–|–|
|Company owner|membership, billing, audit|create, assign, tenant parties|–|–|–|–|
|Catalogue editor|–|manufacturer and supplier records|tenant catalogue, upload versions|–|–|–|
|Project manager|–|edit assigned project, contacts, assign approved roles|link permitted catalogue, read|read|register, reports|–|
|Controller|–|read|upload, read project|read|draft, assemble, submit, transmit issued bytes|invite, revoke|
|Engineer|–|read|read linked sources|extract, verify, compare|draft, resolve comments|–|
|Technical reviewer|–|read|read linked sources|read, return, sign|review manifest|–|
|Release officer|–|read|read linked sources|read|issue, withdraw|–|
|Observer|–|read|–|–|register metadata|–|
|Consultant|–|–|–|–|–|view assigned issue, comment, decide if delegated|
|Supplier|–|–|–|–|–|upload to assigned request|
|Worker|–|–|single leased input|return candidates|–|–|

Only company owners may grant reviewer or release authority. No self-elevation. Project managers cannot assign themselves or widen scope. Protect the last active owner. Require audited independent approval for privileged role changes once a second owner exists. No implicit bulk export. Controllers export authorized issued packages, designated managers export scoped reports. External download requires an explicit grant. Tenant audit access exposes event metadata only.
