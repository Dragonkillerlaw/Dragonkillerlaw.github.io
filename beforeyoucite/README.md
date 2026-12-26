BeforeYouCite developer notes · 0.11.0

[Open the app](https://dragonkillerlaw.github.io/beforeyoucite/) · [User guide / 中文指南](../README.md)

Run locally

Open index.html directly in an up-to-date desktop Chrome or Edge browser. The app bundles Mozilla PDF.js and the matching worker. The synthetic demo needs no input files. It includes a copied region in A, a rotated copy B, the corresponding region in B, and separated mirrored strips in C.

Build from source

Use Node 24. From the beforeyoucite folder run

```sh
npm ci --ignore-scripts --omit=optional
npm test
npm run build
```

The build script inlines the app, CSS, matching worker and gzip-compressed PDF.js modules in index.html. Commit the regenerated file when changing the source. No npm dependencies are needed at runtime.

What is measured

- Local remains the default. The browser can optionally send requests directly to Gemini 3.5 Flash-Lite. Supply your own key when prompted. No developer key or intermediary server is included. Importing files never sends them. The application clears the password field on submission and keeps the key in the running request loop only. Reports cannot make model requests. A failed or interrupted batch keeps completed work in the current tab. Press Send again to request the remainder.
- Quick review groups at most 12 non-folded, within-document candidates per sheet, with up to 380 characters per detected caption. A page is associated with captions only if counts agree. A clipped or mismatched caption can mislead the model. Graphics, shared controls, overlays and time sequences are folded. Uncertain and unexpected matches stay visible above the cutoff. Incomplete response lists do not change any priorities for that group.
- Deep review reuses quick review, then sends groups of up to 12 full extracted images with a long side of at least 160 working pixels. Groups do not overlap. A group yields up to 12 pairs of normalized boxes. The local worker tries reflections, rotations, translation and modest scale changes. It also compares interiors of other panels in each nominated image pair. Up to 36 panels per image and 24 short-listed comparisons per image pair are used for this extra search. All new scores come from locally decoded JPEG previews. Candidate boxes must pass grayscale correlation, high-pass and residual checks. Agreement concentrated in few tiles may be folded. No AI-only box is a verified match.
- Only the local algorithm compares different files. Key access, pricing, daily quota and privacy depend on the user's Google project. Cloud review is not suitable for confidential manuscripts. No generated report includes the key or caption fragments supplied to the model.

- During PDF extraction the app accepts browser-decoded video frames as well as bitmaps. A failed image decoder need not terminate extraction of later operators on that page. The reader groups recurring small margin images by placement and a 24 × 24 RGBA sample. Page-shaped, faint, mostly transparent overlays are grouped by their sampled artwork. These classes are removed before comparison on recurrence across at least three pages in one document. Coverage lists exclusion counts. Unusual layouts can evade or confuse the filter.
- The worker also searches for rows of at least three roughly aligned, separated bands of either polarity. Lane profiles screen candidates before correlation, edge and residual texture checks. Rows with even lane counts of six or more can also be tested as two halves. The search keeps up to 32 row descriptors per image, 900 per batch. This is a shape heuristic. It cannot identify a protein or rule out splices.
- Dark panels use a tighter sampling area to reduce corner-label matches. A second route for less similar local descriptors checks the texture surrounding the center patch before voting. Weak support in the outer ring may lower the priority of two-vote matches. Backgrounds, labels and low-contrast crops remain challenging.
- The worker uses half-resolution RGB samples to identify plausible single-channel and composite views in aligned, unrotated regions of one image. Clipping, gradients and flat areas provide evidence for possible graphics. These results remain in exported reports and can be shown with the lower-priority checkbox. The filters can hide genuine reuse. The optional type settings classify matches by geometry and search method, not by the experiment described in the caption.

- app.js reads embedded raster image operators with PDF.js. Input images are scaled to at most 1024 pixels on the longer side. Page and image numbers are one-based extraction labels. The embedded raster may differ from the cropped, rotated or recolored figure on the page. The displayed preview is JPEG compressed after computing the scores.
- engine.mjs checks whole images at similar aspect ratios using grayscale Pearson correlation on 32 × 32 thumbnails. Eight rotations and reflections of a square are supported.
- Panel search supplements whole-image and local matching. Both continue when segmentation fails. It groups dense, non-white pixels into connected components and trims labels using horizontal and vertical projections. It keeps at most 64 eligible rectangles per image and 1,800 per batch. Preview numbers are assigned by descending area within each image. They are independent of figure letters.
- The panel matcher compares normalized 8 × 8 grids, then verifies compatible orientations and aspect ratios on 40 × 40 grayscale samples. It also compares high-pass detail and residuals after removing row and column averages. Long horizontal strips use a narrower band-centered crop and stricter detail checks. Orange boxes show the compared interiors. Thin borders, dark backgrounds, touching panels and very faint figures may break segmentation. Similar lanes can still match by chance.
- Local search finds contrast peaks at scale factors 1, √2, 2 and √6.4. It rejects smooth, highly directional and periodic patches before voting. Two sign hashes on a normalized 5 × 5 descriptor propose matches. Verification samples a 17 × 17 grid spanning roughly 17 to 43 working pixels, including mirrored orientations and rotations in 15° steps.
- A local candidate needs two or more distinct centers that agree on orientation, scale and displacement. The strongest window must score at least 0.80, with supporting windows at 0.86 or higher. Use the location selector to check up to 12 windows per candidate. Boxes show sampled evidence, so repeated regions can extend outside them.
- Each image pair can contribute one whole-image result, panel matches and up to four local groups. Near-identical whole images (r ≥ 0.97) skip cross-image panel and local matching. The slider filters by the highest correlation in each group without rerunning the scan. The default 0.92 has not been calibrated on a representative corpus. Several groups can describe one overlap.
- Runtime bounds include 250 images, 45 million working pixels, up to 2,200 points divided by the scale factor per level (rounded up), 256 entries per hash bucket, 900 votes per transform per pair and 5,000 results. Split large batches if the search limit warning appears. Files in separate batches are not compared.
- Each source dimension must be at least 64 pixels. Very narrow images, PDF images above 20 megapixels, vector paths, some masks, repeat operators and unsupported encodings can be omitted or grouped. Filtering plot elements can also suppress genuine matches in heat maps, blots and smooth or periodic specimens. Small crops, low contrast, pixel noise, arbitrary angles and scale differences can evade detection. Similar backgrounds and templates may trigger alerts. Always check the published panels in context.

Statistics in v0.5

- statistics.mjs uses PDF text in extraction order, plain text, or numeric cells in simple, single-line CSV/TSV. Paste supports 2 million characters and data files use the first 4 MB. Limits per document are 50,000 decimals or 2,000 checks. The coverage panel indicates truncation. Image limits are independent of text extraction. Image OCR is out of scope. tables.mjs recognizes a subset of text-layer layouts, with a separate cap of 2,500 table relations per document. See [statistical checks and evaluation](STATISTICS.md).
- Endings are literal strings, grouped by document, displayed precision, percent sign and delimited column. The threshold requires at least two occurrences, minimum group size and minimum share. The defaults (last two digits, n ≥ 20, share ≥ 20%, at least 3 distinct numeric values) are adjustable heuristics. Full matches to supported tests and common explicit p-value expressions are excluded from plain text ending counts. Other text, references and thresholds can contaminate the sample. Isolate a single comparable column for review.
- The p-value reader expects a nearby statistic, degrees of freedom where applicable and a p comparison with a decimal point or integer. It uses upper tails for F and chi-square. For t, Pearson r with reported df, and Z it compares both signed one-sided probabilities and the two-sided probability. It tests overlap after half-unit rounding of the statistic and equality-reported p. Degrees of freedom and inequality boundaries are held fixed. The significance label uses the chosen alpha. See [method review and limitations](STATISTICS.md) for directional tests and corrections.
- The parser accepts optional N in chi-square tests and common scientific notation. Some legacy PDF glyphs are resolved using the font’s Encoding differences. Cross-page matches and interpreted degrees of freedom are marked for review. Review original methods before interpreting any mismatch.
- The integer checks expect explicit adjacent patterns such as n = 20, M = 3.47 and n = 30, 43.8%. They allow either rounding tie and require unweighted observations, an exact denominator and, for means, one integer observation per person. See [GRIM](https://doi.org/10.1177/1948550616673876) and [statcheck](https://statcheck.io/) for related methods. This implementation runs independently in the browser.
- stats-ui.js renders the evidence and adjustable thresholds. Offline reports retain extracted numeric tokens, matching table labels, table cells and matched excerpts, including values below the alert threshold. Handle reports like the original data. The demo is synthetic.

Testing and contributions

[Run the reproducible benchmark and see the v0.3 results](BENCHMARK.md).

The Node tests cover local reflection, image-to-image contrast changes, quarter and oblique rotations, a narrow overlap, a resized crop, hatched bars, separated panels within and across files, and negative controls. For UI changes, also try the demo, two PDFs with a shared figure, an unreadable file, and an exported report reopened offline. Please provide synthetic or redistributable examples when reporting issues. Avoid posting confidential manuscripts.

Licensing

Original BeforeYouCite code and documentation are MIT licensed. [Mozilla PDF.js](https://github.com/mozilla/pdf.js) is distributed under Apache 2.0. Its notice and license are embedded in the offline app. Older website files outside this project retain their original terms.
