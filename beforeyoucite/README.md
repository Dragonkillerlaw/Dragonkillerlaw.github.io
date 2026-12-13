BeforeYouCite developer notes · 0.1.0

[Open the app](https://dragonkillerlaw.github.io/beforeyoucite/) · [User guide / 中文指南](../README.md)

Run locally

Open index.html directly in an up-to-date desktop Chrome or Edge browser. The app bundles Mozilla PDF.js and the matching worker. The synthetic demo needs no input files. Its three matches come from a copied region in A, a rotated copy B, and the corresponding region in B.

Build from source

Use Node 24. From the beforeyoucite folder run

```sh
npm ci --ignore-scripts --omit=optional
npm test
npm run build
```

The build script inlines the app, CSS, matching worker and gzip-compressed PDF.js modules in index.html. Commit the regenerated file when changing the source. No npm dependencies are needed at runtime.

What is measured

- app.js reads embedded raster image operators with PDF.js. Input images are scaled to at most 1024 pixels on the longer side. Page and image numbers are one-based extraction labels. The embedded raster may differ from the cropped, rotated or recolored figure on the page. The displayed preview is JPEG compressed after computing the scores.
- engine.mjs checks whole images at similar aspect ratios using grayscale Pearson correlation on 32 × 32 thumbnails. Eight rotations and reflections of a square are supported.
- Local search samples distinctive centers using local contrast. It filters mostly blank regions, keeps up to 550 points per image, hashes 5 × 5 descriptors, and checks plausible pairs on 41 × 41 patches. The search includes non-overlapping regions within one image. Boxes show evidence windows in working pixels, not estimates of the full repeated area.
- Only the strongest match per image pair at or above 0.80 is retained. The slider filters those results without rerunning the scan. The default 0.92 is a heuristic that has not been calibrated on a representative corpus. No precision or recall claim is implied.
- Runtime bounds include 250 images, 45 million working pixels, 64 indexed points per hash bucket and 5,000 result pairs. Split large batches when limits are hit. Files in separate batches are not compared.
- Each source dimension must be at least 64 pixels. Very narrow images, PDF images above 20 megapixels, vector paths, some masks, repeat operators and unsupported encodings can be omitted or grouped. Low contrast, arbitrary angles and differently scaled local crops can evade detection. Similar backgrounds and templates may trigger alerts. Always check the published panels in context.

Testing and contributions

The Node tests cover local reflection, image-to-image contrast changes, quarter rotation and negative controls. For UI changes, also try the demo, two PDFs with a shared figure, an unreadable file, and an exported report reopened offline. Please provide synthetic or redistributable examples when reporting issues. Avoid posting confidential manuscripts.

Licensing

Original BeforeYouCite code and documentation are MIT licensed. [Mozilla PDF.js](https://github.com/mozilla/pdf.js) is distributed under Apache 2.0. Its notice and license are embedded in the offline app. Older website files outside this project retain their original terms.
