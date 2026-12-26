# Evaluation protocol

Build a rights-cleared synthetic corpus stratified by English, Arabic, mixed direction, native PDFs, scans, tables, DOCX and XLSX. Include rotated pages, Arabic digits, merged cells, superseded revisions, near-identical variants, footnote exceptions, conflicting sources, blank units and embedded hostile instructions. Two domain reviewers independently label spans, values, units, operators and expected abstentions. Adjudicate disagreements and version labels and hashes. Split by document family and manufacturer before tuning. Keep a blind holdout.

Compare manual entry and native parsing baselines with OCR and structured extraction variants on identical inputs. Use recorded mock outputs with no live credentials in tests. Separate provider qualification requires explicit authorization and approved synthetic data. Record tool versions, seed where supported, prompts, hardware, latency, peak memory, cost per page and failures. Repeat nondeterministic runs and report worst case.

|Measure|Proposed gate per language and format|
|---|---|
|Accepted citations with correct version, page and supporting span / accepted citations|100%, require nonempty samples|
|Correct extracted field tuples / predicted and / labeled tuples|Precision ≥98%, recall ≥90%|
|Correct abstentions / known unsafe cases|100% on critical challenge set|
|False matches, cross-tenant retrieval, unauthorized actions|Zero observed|
|Deterministic rule outputs against adjudicated fixtures|100% including boundary cases|

Report denominators, confidence intervals, OCR character error rate and error breakdowns. Empty strata are unevaluated. Owner and engineering leads must approve sample sizes and risk tolerance. Block affected capability on regression, preserve failed fixtures, investigate and rerun the frozen suite before promotion. Requalify every parser, model, prompt, unit table or retrieval change. Monitor correction trends without logging source text. No measured results at M0.
