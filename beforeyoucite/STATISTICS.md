BeforeYouCite · Statistics in v0.5.0

[Open the tool](https://dragonkillerlaw.github.io/beforeyoucite/) · [Source and build](README.md)

Reading the results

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

Regression sample

The v0.4.0 to v0.5.0 comparison reused 30 SHA-256 matched PDFs (522 pages) in a local Chrome session. The first 10 were selected from PubPeer discussions and include method questions and a format control. The other 20 were a convenience sample of PLOS ONE working-memory papers from 2020–2024. No PDF was manually cleaned. Statistics-only mode used alpha .05, a two-digit ending, minimum n of 20 and minimum share of 20%. The new distinct-value minimum was 3.

- Four independently recalculable inconsistencies in two PDFs went from 1 to 4 located. These examples motivated development. This is a regression check on known cases, with no estimate of general sensitivity.
- Across all 30 PDFs, inline matches increased from 96 to 113. The new table reader checked 328 relationships and raised 51 conditional prompts in five source documents. Different prompts may describe the same underlying denominator or reporting issue.
- In the comparison sample, two constant-driven ending prompts across 16 eligible papers dropped to zero. The number of papers receiving any numeric or ending alert decreased from 5/20 to 4/20. The previously flagged eight inline statements remained flagged. One additional paper had 24 compatible count checks.
- Under the same distribution and rounding assumptions, no compatible, classified p-value expression was flagged in either version (0/82 and 0/83). One additional compatible expression in each version was deferred for method review. Correctness of the underlying statistical design was not assessed. Unmatched expressions are outside these denominators.

Run npm test to exercise synthetic examples and negative controls. All calculations run locally. The generated HTML report contains numeric excerpts and should be handled with the same care as the source material.
