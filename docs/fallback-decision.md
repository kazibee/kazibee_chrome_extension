# Intent fallback decision (#12)

Decision: keep the implementation model-free and defer targeted model fallback.
This is an evidence-backed decision for the measured authored fixtures, **not** a
claim that all release/live-site intent-accuracy targets are met.

The connected desktop observation test runs actual extension PNG → local external
detector/OCR → authenticated resolution → public browser_use/history. At DPR 1 and
2 its independent authored scorer reports expected=5, correct=5, missing=0,
unexpected=0. It explicitly keeps an unmatched visual with null purpose and an
unmatched OCR text item; N03 keeps an unnamed populated field unresolved with no
value leakage. N01–N05 distinguish merged controls, reverse recovery, unmatched
content and ambiguous provenance. Actual detector/OCR smoke was separately run;
it does not establish live-account intent accuracy.

For these model-free runs, fallback model call fraction is 0%, incremental fallback
model latency is 0 ms and fallback model cost is zero. Detector/total latency is
not zero and no p50/p95 claim is made. There is no on/off model comparison because
no fallback implementation exists. Credential/timeout/malformed-model-reply tests
are therefore not applicable to a disabled, absent path. Live YouTube/Gmail and
full #14 qualification remain needed before release-wide fallback adequacy can be
accepted. Do not hide collector truncation, stale geometry or unsupported coverage
with a model label. A future fallback requires desktop opt-in sharing policy,
targeted redacted crops, bounded cost/time/tokens, current-evidence cache keys,
cancellation and explicit model provenance; it cannot create browser authority.
