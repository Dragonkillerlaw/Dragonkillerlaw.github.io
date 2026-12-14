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
