BeforeYouCite v0.13.0 · offline deep mode, flow profiles and table checks

All 44 original PDFs (643 pages) were re-extracted. The original 244 local matches agreed in location, transformation and score within 0.000001. The fixed 40 targets were counted once each using the original rules below. The new offline search ran before both model-assisted views. Switching back to local deep reproduced its list without running the sweep again.

| Mode | Retractions with a target / 14 | Known targets / 40 | Recovered / 24 | Comparison papers / 30 | Comparison alerts | Mean seconds / paper |
| --- | --- | --- | --- | --- | --- | --- |
| Local 0.92 | 9 | 15 | 0 | 15 | 37 | 3.17 |
| Local deep | 14 | 30 | 14 | 18 | 41 | 3.96 |
| AI quick | 10 | 16 | 0 | 9 | 17 | 5.85 estimated |
| AI deep | 14 | 30 | 14 | 12 | 24 | 11.63 estimated |

Both deep views found 17/24 microscopy, 9/12 blot and 4/4 histogram pairs. The four histogram pairs come from one [PLOS ONE retraction notice, Figure 7](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0194455). The notice identifies additional pairs outside our preselected targets. Only synthetic examples covered dot plots. A pair of ordinary bar charts initially triggered the histogram reader. A check for wide plateaus removed that match. The same development sample informed the fix and thresholds. These results cannot predict performance on unseen papers.

Comparison alerts measure review workload. For local deep 18 alerts had plausible explanations and 23 were unresolved. For AI deep those counts were 7 and 17. The true false-positive rate is unknown. Two comparison files hit internal search limits.

The local times sum this run's extraction and matching stages. AI estimates include previous request times for 77 saved Gemini responses, including two service retries but excluding deliberate pacing. No new cloud calls were required. The replay verified request hashes. For one comparison file a second browser JPEG rendering after switching modes differed from the initial crop sheet. We used the sheet produced at extraction, matching the original request exactly. Statistical checks were tested separately with constructed examples.

BeforeYouCite v0.12.0 · independent panel and strip search

We reran the same 44 PLOS ONE PDFs (643 pages) with the same 40 preselected concerns across 14 retracted papers and 30 comparison papers. Each PDF ran individually. The 244 original local candidates matched the previous run in coordinates, transform and score within 0.000001. All 77 request bodies matched the saved Gemini requests by SHA-256. The browser replayed the 33 quick and 44 full-figure responses without making new cloud calls.

| Mode | Retracted papers / 14 | Targets / 40 | Recovered / 24 | Comparison papers / 30 | Comparison alerts |
| --- | --- | --- | --- | --- | --- |
| Local 0.92 | 9 | 15 | 0 | 15 | 37 |
| Local type cutoffs | 10 | 16 | 0 | 16 | 37 |
| AI quick | 10 | 16 | 0 | 9 | 17 |
| AI deep | 14 | 26 | 10 | 12 | 24 |
| AI deep, uniform 0.92 | 14 | 24 | 9 | 13 | 24 |
| AI deep, uniform 0.80 | 14 | 26 | 10 | 15 | 35 |
| Deep including folded, 0.80 | 14 | 27 | 11 | 28 | 175 |

The denominator of 24 refers to targets missing from the entire original local pool. The v0.11.0 deep pool reached two of them below its default cutoffs. Both are now visible. The independent local sweep supplied all ten recovered default matches, including five microscopy pairs and five blot pairs. One more small microscopy pair had spatially concentrated support and was folded. Default deep coverage was 17/24 microscopy, 9/12 strips and 0/4 flow plots. The local time-sequence safeguard retained an existing match suppressed by the previous AI review.

Comparison papers lack a known relevant notice in this sample. The trigger rate measures review burden. Of the 24 comparison alerts in deep mode, seven had plausible benign explanations and 17 remain unresolved. This sample informed development, including the extra preset. Coverage on other journals and held-out papers is unknown. Two comparison scans reached local resource limits. The statistical reader was outside this image benchmark.

Mean local scan time was 3.06 s per paper and additional local verification took 1.21 s. With the recorded API times and crop preparation, estimated quick and deep totals are 5.74 and 11.73 s (medians 3.90 and 8.89 s). They include two historical service retries and exclude voluntary request pacing. These are estimates for fixed model outputs. A new service run can change both output and latency.

BeforeYouCite v0.11.0 · three modes

The same 44 PDFs, image coordinates and 40 preselected targets described below were used again. All 244 original candidates agreed in location, transformation and score within 0.000001. The API received extracted JPEGs or crops and available caption excerpts, with no target coordinates or review labels. Gemini 3.5 Flash-Lite completed 33 quick requests for 121 candidates in 32 papers, plus 44 full-figure requests covering 290 images. No response was substituted for a missing document.

| Mode | Retracted papers / 14 | Target pairs / 40 | Newly recovered / 24 | Comparison papers / 30 | Comparison alerts |
| --- | --- | --- | --- | --- | --- |
| Local 0.92 | 9 | 15 | 0 | 15 | 37 |
| Local type cutoffs | 10 | 16 | 0 | 16 | 37 |
| AI quick, type cutoffs | 9 | 15 | 0 | 9 | 17 |
| AI deep, type cutoffs | 9 | 15 | 0 | 12 | 22 |
| AI deep, uniform 0.80, folded excluded | 9 | 17 | 2 | 15 | 33 |
| All deep candidates including folded | 10 | 18 | 2 | 27 | 146 |

None of 86 direct model proposals recovered a missing target. In an exploratory follow-up we searched additional panels of the same suggested images. Two previously missed microscopy pairs scored 0.8945 and 0.8206. Neither passed the 0.92 region default. Both papers already had matches. Both AI modes demoted a known overlap as a time sequence. The typed strip cutoff picked up one known pair missed by uniform 0.92. All results are specific to this development sample. The model may return different boxes on another run.

The 30 comparison papers have no known matching notice in the sample. Their trigger rate estimates review burden, not a validated false-positive rate. The main queues contained 17 / 6 / 7 plausibly explained alerts and 20 / 11 / 15 unresolved alerts for local, quick and deep. Mean seconds per paper were 2.04 / 4.72 / 9.67. These are sums of measured phases including two service retries but excluding voluntary pacing between calls. We ran the local scanner once, reused the inputs and replayed responses against the identical browser requests to verify result lists. This is not a blind evaluation.

BeforeYouCite v0.10.0 · paired PDF comparison

The comparison uses the local v0.9.0 image preview with JPEG extraction and initial watermark fixes as its baseline. This is a development sample. Both versions used the same 44 PDF hashes, 643 pages, 40 preselected concerns in 14 retracted articles, and 30 comparison articles from PLOS ONE. Each PDF ran separately in Chrome. Each primary box must fall at least 80% inside its respective annotated region with the expected transformation. Either order is accepted. Multiple matches for one pair count once.

At a uniform 0.92, 10/40 became 15/40 pairs and 6/14 became 9/14 papers. Microscopy went from 9/24 to 12/24, strips from 1/12 to 3/12 and flow plots stayed at 0/4. The comparison queue went from 73 to 37 alerts across 22 to 15 papers after removing the baseline's 3,071 repeated publisher logos. The new version suppressed those logos at extraction. Of 88 other candidates, 51 were folded away and remain inspectable. The main queue contained 17 explainable matches across 10 papers and 20 unresolved matches, compared with 52 explainable across 18 papers and 21 unresolved in the earlier queue.

The optional strip/region/whole cutoffs of 0.89/0.92/0.97 found 16/40 pairs in 10/14 papers with 37 comparison alerts in 16 papers. At uniform 0.96 there were 12/40 pairs in 8/14 and 19 comparison alerts in 8 papers. Two comparison documents reached internal limits in both runs. Possible benign explanations include labels, charts, channel overlays and time series. Comparison papers have no known relevant notice in our screening. They have not been certified free of image problems. These results measure review burden and performance on known targets. An independent sample is needed for generalization.

BeforeYouCite v0.3 evaluation

At the default 0.92 threshold, v0.2 located 3 of 12 selected pairs and v0.3 located 6. The three new hits are blot pairs. Six selected pairs were missed. The set contains three deliberately selected public figures with known concerns. These numbers do not estimate accuracy in a reading list.

Scope and scoring

The 12 comparisons and test code were fixed before implementing the panel matcher. The developer saw the source figures to label the rectangles. The new images were kept out of iterative tuning, and were first scored in the browser after development. This is an internal check with visible labels. Future runs on these inputs are regression tests. Use separate unseen articles to test generalization.

The comparison uses the primary boxes in an alert, allowing either order. At least 80% of each reported box must be inside the corresponding reference rectangle. The orientation must match, with no extra rotation. Unspecified flips are scored as unchanged. Multiple alerts for a target count once. A trio contributes three pairwise comparisons. Matching a small part does not prove that the entire panel was duplicated. The notices describe editorial concerns with varying degrees of certainty.

Both releases processed the same three publisher PNGs together at the default threshold in the same browser. No pre-cropping or paper PDF extraction was involved. The default queue contained 3 and 6 entries respectively, all matching one of the selected pairs. This positive-only sample cannot measure false positive rates.

Selected pairs and misses

- [Dasari et al., Fig. 3A](https://doi.org/10.1371/journal.pone.0011813) · [PLOS notice](https://doi.org/10.1371/journal.pone.0327907). V0.2 found 0/3. V0.3 located the left Bax / Bad pair under vertical reflection (r = 0.9628). Both missed left versus right Bcl-2 and left versus right GAPDH.
- [Cai et al., Fig. 9](https://doi.org/10.1371/journal.pone.0058647) · [PLOS notice](https://doi.org/10.1371/journal.pone.0305938). V0.2 found 0/2. V0.3 located H1 versus Tubulin in A (r = 0.9611) and in B with horizontal reflection (r = 0.9659).
- [Arora et al., Fig. 5](https://doi.org/10.1371/journal.pone.0098370) · [PLOS notice](https://doi.org/10.1371/journal.pone.0296553). Both found 3/7. They located A MDA-MB-468 D2 / D3, A MDA-MB-453 D1 / D2 flipped, and B MDA-MB-231 D1 / D2. Both missed the two comparisons involving A MDA-MB-231 D3, B MDA-MB-468 control / D1, and B MDA-MB-231 control / MDA-MB-453 D1.

Reproduce the comparison

1. Use Node 24 inside the beforeyoucite directory. Run `node benchmark.mjs --urls` to list source files and notices. Save the large publisher images as the printed filenames in a separate folder.
2. Open index.html, select the three PNGs together in printed order, then export the report. The previous app is available at [commit 9642178](https://github.com/Dragonkillerlaw/Dragonkillerlaw.github.io/tree/9642178da1a323935e83784ce306ed1f09d20281/beforeyoucite).
3. Run `node benchmark.mjs --report report.html path/to/pngs` for each report. The scorer reads JSON without executing the HTML. It checks the supplied originals by SHA-256 and checks report filenames and working dimensions. The report does not authenticate the originals. Use the exact verified files for the scan. Browser resampling can affect results.

Synthetic controls

Run `npm run benchmark` for 48 deterministic single-image cases with separated rectangular panels. Each of the three families contains eight positives with contrast changes and flips or unchanged orientation, and eight controls without an inserted copy. To evaluate the previous engine, save its engine.mjs separately and run `node benchmark.mjs --engine path/to/previous.mjs`.

- Textured panels yielded 8/8 hits in both versions.
- Simulated strips improved from 0/8 to 8/8.
- Smooth panels improved from 7/8 to 8/8.
- Neither release flagged any of the 24 negative controls. These generated examples have simpler layouts than many published figures. Correct panel counts measure the number of regions only.

Earlier development batch

All 11 v0.2 candidates at 0.92 in the earlier 47-image batch were retained. V0.3 returned five additional panel candidates. Their status is unverified. One browser run took about 12.4 s versus 13.6 s including file import and initial rendering, excluding report export. Timing varies with hardware and browser. The earlier batch informed development and is excluded from the 12-pair test.
