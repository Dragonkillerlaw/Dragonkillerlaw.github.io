BeforeYouCite · Statistics in v0.15.0

[Open the tool](https://dragonkillerlaw.github.io/beforeyoucite/) · [Source and build](README.md)

Reading the results

Known random sequences / 已知随机序列核查

The separate local sequence panel compares numeric columns with a small fixed library of scientific simulation outputs. Try the simulated series on the main page. It deliberately contains a match. With your own data, first check the measurement description, source files, analysis code and any disclosed simulation, imputation or graphical jitter. A match indicates numerical agreement. It cannot establish how a number entered a paper or the authors’ intent.

请提供原始顺序的数值列，尽量使用补充材料中的源数据，避免先排序或四舍五入。网页会列出原始单元格、拟合和后续核对值、误差及参考序列的位置。先核对论文有没有说明模拟、插补或绘图抖动，再决定是否需要进一步核查。查不到匹配也不能证明数据真实。

- Input can be an unencrypted XLSX workbook, UTF-8 CSV/TSV or a pasted numeric column. The other statistical checks do not read XLSX. The sequence check skips PDFs, figures and TXT files. A break in a column ends the current run. CSV and TSV accept one record per line, decimal points and scientific notation. Unsupported quotes, very long records or limits stop the scan and produce a partial-coverage message. Text files used for this check have a 4 MB read limit, 256 columns, 65,536 characters per line and 100,000 fields. Pasting is limited to 2 million characters.
- XLSX uses visible, literal numeric cells only. Hidden rows and columns, formulas, dates, errors, blank cells and numbers stored as strings can interrupt a series. It accepts standard UTF-8 OpenXML with stored or deflated ZIP entries. Limits include 16 MiB on disk, 32 MiB declared uncompressed, 8 MiB per parsed XML part, 512 archive entries, 64 sheets and 100,000 sheet cells. For oversized workbooks, export a smaller sheet with full precision and keep the original row order.
- Each of 10 seeds (0, 1, 7, 10, 42, 100, 123, 1234, 2024, 2025) starts a fresh 1,024-value sequence for each of six functions. These are NumPy RandomState randn and random_sample, NumPy default_rng standard_normal and random, and Python random gauss and random. No additional libraries, seeds or transformations are inferred. The technique is related to [Blacklight’s worked examples](https://blacklight.science/posts/papers-report-rng-data/) and the independent [Metascience Observatory project](https://github.com/The-Metascience-Observatory/metascience-observatory-rng-detector). Our implementation and operating limits are separate.
- Index contiguous 12-point candidate windows by the relative shape of the first five values. For a candidate alignment, fit one linear shift and scale on those five values by least squares. Check every point in order including at least seven additional values. Every absolute error must be at most 0.00000005 times the range of the first five observed values. Extend until a gap, repeat, mismatch or limit. Count overlapping starts separately in coverage and merge hits for the same alignment. Displayed positions start at 1. The coefficients shown in the summary are rounded. Expand the comparison to see full precision.
- Eligibility filters skip coarse, nearly constant, very large relative to the range, insufficiently varying, and near-duplicate values. The initial five numbers must span at least 0.00000001 and at least 5% of the full window range. Two direction changes and at least six non-integer observations off a coarse decimal grid are required. See rng.mjs for exact numerical tests. Scanning stops or truncates at 256 eligible columns, 200,000 stored entries, one million candidate comparisons, 24 hits or 8,192 evidence points per input. The panel distinguishes no eligible windows, no match, partial coverage and read errors.
- This is a conservative screening rule with a fixed tolerance. Searching many offsets and series creates many opportunities for a match. The later points verify the fit, but participate in candidate selection and are not a separate blind dataset. The displayed error is not a p-value. Unlisted generators or seeds, transformed, clipped or reordered series and values rounded for publication can escape detection. The tool makes no estimate of the prevalence of generated data.

One discrepancy / 仅一处不符

This optional review section appears separately when a complete run has exactly one discrepant point. Inspect that cell, units, sign, and any data processing steps. A difference by itself does not establish that the observation or the reference value is the correct one.

- Consider each uninterrupted column run of 15–512 finite numbers once, starting at its first value. Reference offsets can vary. The same first-five fit and pointwise tolerance apply. The discrepant point must have at least five matching values on each side. Missing cells split the series. Repeated values and coarse numeric grids can prevent a check. A truncated text read disables this section for that input.
- The coverage count measures full runs that pass eligibility checks and enter the reference index. The additional verification budget covers up to one million point comparisons with up to 12 retained results. A partial scan is marked. The longest run is kept per column and alignment, breaking ties in favour of the earlier run.
- A strict sub-run and an enclosing run with one discrepancy can both appear. Do not sum the two counts. The reported maximum error for the matching points excludes the marked discrepancy, whose observed value, estimate and absolute error are shown separately.

位置和误差均可展开核对。核查仅从完整列段的第一项开始。差异若位于首尾五项、同一段内有多处超差、数值经过低精度舍入或缺失隔断，都可能无法提示。核对时请保留原始记录。

Development check in v0.15.0

Compared with v0.14, each precomputed reference now has 1,024 draws instead of 512. The separate single-discrepancy rule checks full runs up to 512 cells long, at any covered offset. The tolerance for strict comparison is unchanged.

- The new synthetic suite included 30 single-edit columns and 28 controls. It identified all 30 modified positions, including sign flips, larger changes and small changes just above the tolerance. None of the 28 controls triggered the single-discrepancy rule. The first five points define both the coefficients and tolerance of each run. For eight small edits, a shorter run that started elsewhere also passed the strict test at the edited cell. The interface explains this overlap. All 28 strict sub-runs across the suite were identical in the previous and current versions.
- Replaying the earlier 75 files retained all 35 reference matches, plus a single-discrepancy prompt for a deliberately changed cell. None of the 1,200 independent control columns triggered either check. These are synthetic development tests. The published workbooks used for case review were selected for known numerical patterns and cannot establish a real-world false-positive rate.

Development check in v0.14.0

The local browser workflow located all 35 expected runs in a synthetic suite of 75 files. This included 24 raw, shifted or embedded cases, three restarts after an interruption and eight runs from the modern NumPy interface. The expected labels account for both NumPy interfaces. No other runs were reported. In particular, 1,200 control columns of 30 values each, spanning ten distributions from independent streams outside the library, triggered no sequence matches. These are development checks of numeric matching. They do not estimate sensitivity or false alarms in published papers. A known real-data example is the [open workbook](https://zenodo.org/records/17702665) linked by [PLOS ONE](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0344573). It was already known during development and is excluded from those counts.

Correlation matrices and exact repeats

Choose comma-separated input, paste this synthetic matrix and open Table alerts.

```csv
Correlation,A,B,C
A,1,.90,.90
B,.90,1,-.90
C,.90,-.90,1
```

Each pair is in range, yet the three coefficients together imply a negative determinant even allowing for rounding. This is a consistency check for correlations calculated on the same observations by the same method. Pairwise deletion, different samples, two groups printed on opposite triangles or reliability estimates on the diagonal can explain a prompt.

- Supply one CSV or TSV matrix per file or paste, with 2–64 unique labels repeated in the same order down the first column. A lower triangle is sufficient. Put Correlation or 相关矩阵 in the top-left cell if more than one diagonal entry is missing or different from 1. The reader checks range, diagonal, symmetry and each complete three-variable determinant. Either side of the diagonal supplies a pair. A pair absent from both sides stays missing. The report shows the number of complete triples examined and up to 100 prompts.
- Each coefficient can vary by half a unit in its last printed digit. Mirrored intervals must overlap. For complete matrices the reader also tries to find a vector x for which even an upper bound on xᵀRx is negative. The vector shown is in column order with trailing zeros omitted. An inconclusive bound or an empty prompt list cannot certify that a matrix is feasible.
- Exact repeats are separate from the adjustable decimal-ending filter. At least half of 20 or more numeric entries in one column and unit must equal the same non-integer for a value prompt. For example, 100 copies of 0.72 yield one prompt. A row prompt requires two or more matching complete rows with at least two numeric cells, including a non-integer. Text columns must match after trimming. Equivalent decimals such as .720 and 0.72 match. Blank and common missing markers exclude a row. Percentages stay separate. The report lists the first 100 matching line positions.
- Use structured data or a pasted column. These checks skip PDF body text and inputs over 100,000 cells. Repeated settings, fixed increments, rounding and replicate measurements are common explanations. Neither these patterns nor their absence can establish whether a random number generator produced the data.

Descriptive statistics in v0.9.0

Choose comma-separated input and paste these rows, or use the demo.

```csv
Variable,Mean,SD,Min,Q1,Median,Q3,Max
A,8,1.3,5,7,8,9,11
B,6,2,3,4,1,8,10
C,12,-1,0,3,5,7,10
```

A passes. B has a median of 1 below its minimum of 3. C has a negative SD and a mean above its maximum. The two discrepancies for C appear together in one result.

- Available order statistics are compared pairwise in the order Min ≤ Q1 ≤ Median ≤ Q3 ≤ Max. Equality is allowed. The mean is compared only with the available minimum and maximum. SD must be at least zero. An SD alone supports only a sign check.
- Column aliases include p25, p50, p75, 25%, 50%, 75%, M, Std, Standard deviation, 最小值, 第一四分位数, 中位数, 第三四分位数, 最大值, 均值 and 标准差. Use a single header row with separate statistic columns in CSV or TSV.
- PDF and plain text also support selected Mean (SD) and Mean ± SD cells, split ± lines, explicitly labelled ranges, paired Mean (SD) and Median [Min, Max] rows, vertical summaries with equal widths, and descriptive columns before numbered lower triangular correlation matrices. The latter require matching coefficient counts and a unit diagonal, except for a final row with the diagonal column omitted. See Sample-complex.txt in the demo.
- Each variable contributes up to one result per group within a block. Group numbers run left to right, including explicit missing slots. Page breaks end a block. Ambiguous N (%) headings, missing columns, decimal commas, rotated tables and unlabelled ranges may be skipped. Check the original headers, labels, units and rounding. A positive SD alone gives no assurance about the mean, precision or data quality.

Regression sample for descriptive statistics

The [retraction notice](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0341378) identifies a median below the minimum in the first Profitability group in [Table 2](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0304589#pone.0304589.t002). This example informed development. All 24 variable groups were extracted. The 15 groups with a printed discrepancy include that example. The other prompts are arithmetic observations, not independent editorial findings.

The paired v0.7.1 and v0.8.0 runs used statistics-only mode and default settings. Outside the target, the earlier ten PDFs supplied 109 SD checks in four papers. Five additional papers supplied 78 complete groups with the five order statistics, mean and SD. Sixty earlier papers supplied another 67 partial groups in six papers. Of these 254 compatible groups, 139 were designated from journal XML before scanning, and the other 115 were verified afterwards. None raised a descriptive alert. These figures do not estimate error rates for unsupported layouts or other populations. The software cannot reconstruct a permutation analysis from a reported p-value.

The v0.9.0 regression used those same 77 PDFs (1,467 pages) with the same settings. Coverage rose from 16 to 30 papers and 278 to 764 descriptive groups. All 486 added groups were matched to source XML by page, block, group position and numeric values after development. Of those, 399 supported only the SD sign check. Another 87 allowed range or quantile checks. The earlier ten papers rose from 109 to 213 groups, the archive from 67 to 421 and the five additional papers from 78 to 106. Both retraction examples were unchanged.

No descriptive alert was raised among compatible comparison groups (0/254 before, 0/740 after). Restricting the comparison to groups supporting more than the SD sign check gives 0/111 and 0/198. The target retained all 15 prompts, including the published discrepancy. Earlier inline, decimal-ending alert counts and other table results were unchanged. This is a development sample, not a blind evaluation. The counts exclude unread cells and do not measure recall across all tables.

Other checks

The six overview counts use different units. All files counts files with statistics enabled. Mismatches, method review and compatible results count inline expressions. The last two filters count table prompts and decimal groups. Use All files to see partial coverage warnings, other table relationships and decimal distributions. Unrecognized expressions have no automatic classification. A file without any recognized expressions is labeled separately. Version 0.7.0 changes the interface without changing the scoring rules.

- In v0.6.0, method review is counted separately. A pending result has no classification and cannot trigger a significance-change label. Its reference values are unadjusted. Check the hypothesis, direction, exact test and correction in the paper.
- An unqualified r(df) uses the Pearson reference calculation. A nearby Spearman, Kendall or rank correlation label sends the result to method review without calculating a Pearson p-value. For example, Spearman r(18) = .50, p = .20 calls for manual review. A method named only in a separate section can be missed. Check the original test and how it handled ties.
- For simple correlations with an adjacent n, the reader assumes independent pairs and df = n − 2. For example, r = .50, p = .20, n = 20 gives a two-sided reference p of about .02477. It also accepts n immediately before r or between r and p. Check the actual number of complete pairs. Nearby partial, weighted and repeated-measure cues can defer this calculation. A standalone p-value or a correlation without degrees of freedom or an adjacent sample size cannot be checked here.
- For t, ordinary r and Z the reader computes both signed one-sided tails and the two-sided p. It uses local direction labels first and recognizes some earlier declarations such as “all tests were two-sided”. A prior mention of one-sided tests can supply a page reference. A different experiment on the same page may use a different method.
- Without an explicit direction, a plausible one-sided explanation for a two-sided discrepancy leads to review. A large opposite tail on its own provides little information for a greater-than inequality, so this fallback excludes such inequalities. Explicitly two-sided results still have to agree with the two-sided calculation. If one-sided testing is specified without direction and neither direction fits, the result still receives a numeric prompt.
- Nearby equivalence, adjustment and permutation cues can also lead to review. The app cannot reconstruct the equivalence margins or the family of comparisons. Text cues can be missed or attributed to the wrong test. A matching alternative does not establish a prespecified hypothesis.

- Inline checks show the extracted statement, page or line, recalculated p and rounding interval. Degrees of freedom that look like a misread 1 are interpreted in the df field only. A test at the end of a page may be joined to a standalone p expression near the start of the next page. Check these joins and repaired values against the source.
- For legacy mathematical fonts the reader consults the glyph names in that specific font. It does not assume that control characters mean the same thing in every file. Image-only PDFs, unfamiliar encodings and nonstandard layouts may have no usable text.
- Decimal endings are grouped by printed precision, unit (% or plain), file and delimited column. A concentrated ending needs 3 distinct numeric values by default. Lower the distinct-value threshold to 1 to include repeated constants. Even below the cutoff, selecting an ending reveals the values and their locations.
- In table results, #1, #2 and so on refer to the extracted group order. Check header alignment before acting. A small discrepancy can result from rounding, changing denominators, weighting, missing data or adjusted means.

Table formats

Try this as comma-separated text.

```csv
count,n,percent,baseline,final,change,lower,upper
12,40,25%,11.20,14.50,4.30,-1,2
20,40,50%,2,6,4,0,3
```

The first group has 12/40 = 30% and a mean difference of 3.30. Values in percent columns use percentage points. Header aliases include 人数, 样本量, 百分比, 初始, 最终, 差值, 下限 and 上限. The parser accepts simple single-line CSV/TSV records. An unlabeled numeric column is used only for decimal endings.

For plain text and PDF text the reader recognizes several layouts.

- Explicit fractions with a percentage, or count (percent) cells aligned by order to sample sizes. A repeated group name may reuse a preceding header only after three nonzero pairs agree with that size in the same column. That size is treated as an upper bound. Verify that the group and population really match.
- A named variable with baseline, final and change rows containing mean ± dispersion. Check whether the same participants contributed to all summaries. The comparison assumes final minus baseline and allows for rounding of all three numbers.
- Adjacent tables with identical variable labels and equal total N split into different group sizes. The reader compares weighted overall means. Equal total N cannot establish shared participants.
- Selected layouts with two group summaries followed by a difference, lower limit, upper limit and p. This checks limit order only.

The app processes text in extraction order. It cannot recover every visual table, supplementary workbook or analysis method. A suggested review is a request to verify arithmetic or context. No inference about intent is supported.

Paired regression check in v0.6.0

Both versions scanned the same 59 SHA-256 matched PDFs (1,062 pages) locally in Chrome, in statistics-only mode with the defaults below. All 607 inline expressions and 624 table checks matched across versions. These convenience samples informed development.

- A challenge set of 25 PLOS ONE articles deliberately included directional tests. Before running v0.5.0, 64 compatible t results in 17 papers were identified. Of those, 14 were recomputed from participant or observation data, 5 from published script inputs and 45 checked from the reported statistic, method and display precision. Four unresolved candidates were excluded. Numeric alerts fell from 18/64 to 0/64. All 18 moved to method review. Pending results rose from 8 to 27 and compatible classifications fell from 38 to 37. In the raw data subset, one alert moved to review.
- In four additional articles, both versions matched 122 preselected count and percentage pairs without an alert. Other table entries were outside the labeled set.
- All four known inline discrepancies from the earlier sample (two F and two chi-square results in two PDFs) remained flagged, as did six selected table prompts in five papers. These table prompts require checking assumptions. The four discrepancies do not measure sensitivity to incorrect directional tests.
- Across the full batch, numeric prompts fell from 78 to 56 while pending results rose from 17 to 39. The total requiring attention stayed at 95. Table and decimal results were unchanged. These counts are unsuitable for estimating population error rates.

Earlier regression sample

The v0.4.0 to v0.5.0 comparison reused 30 SHA-256 matched PDFs (522 pages) in a local Chrome session. The first 10 were selected from PubPeer discussions and include method questions and a format control. The other 20 were a convenience sample of PLOS ONE working-memory papers from 2020–2024. No PDF was manually cleaned. Statistics-only mode used alpha .05, a two-digit ending, minimum n of 20 and minimum share of 20%. The new distinct-value minimum was 3.

- Four independently recalculable inconsistencies in two PDFs went from 1 to 4 located. These examples motivated development. This is a regression check on known cases, with no estimate of general sensitivity.
- Across all 30 PDFs, inline matches increased from 96 to 113. The new table reader checked 328 relationships and raised 51 conditional prompts in five source documents. Different prompts may describe the same underlying denominator or reporting issue.
- In the comparison sample, two constant-driven ending prompts across 16 eligible papers dropped to zero. The number of papers receiving any numeric or ending alert decreased from 5/20 to 4/20. The previously flagged eight inline statements remained flagged. One additional paper had 24 compatible count checks.
- Under the same distribution and rounding assumptions, no compatible, classified p-value expression was flagged in either version (0/82 and 0/83). One additional compatible expression in each version was deferred for method review. Correctness of the underlying statistical design was not assessed. Unmatched expressions are outside these denominators.

Run npm test to exercise synthetic examples and negative controls. All calculations run locally. The generated HTML report contains numeric excerpts and should be handled with the same care as the source material.
