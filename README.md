BeforeYouCite · v0.15.0

[Open the checker / 打开工具](https://dragonkillerlaw.github.io/beforeyoucite/) · [Source and build instructions](beforeyoucite/) · [Offline HTML](https://github.com/Dragonkillerlaw/Dragonkillerlaw.github.io/raw/refs/heads/main/beforeyoucite/index.html)

Check figures and statistics before you cite. BeforeYouCite is a free, local research tool for students working through a reading list. Find similar images, inspect repeated decimal endings and recalculate reported p-values.

把准备引用的 PDF 放进同一个文件夹，比较图片并检查统计报告。展开「粘贴数据或统计结果」，点击「试用 100 个 .72 尾数」即可查看原数和行号。本地模式无需账号、服务器、GPU 或 API 密钥。

Four modes / 四种模式

- Local / 本地模式　Default, no model requests. Import files to scan. 本地初筛默认阈值为 0.92。
- Local deep / 本地深度　Run additional panel, strip and flow-plot checks on this device. 选择本地深度后导入论文，或在已有结果上直接切换。自动开始复查，无需密钥，支持中断和继续。同一文件内每批比较至多 12 张组图。
- AI quick / AI 快速　Gemini 3.5 Flash-Lite reviews paired crops and available caption fragments. Open lower-priority matches to see possible benign explanations. AI 不会删除匹配，切回本地模式可忽略 AI 意见。
- AI deep / AI 深度　Checks suggested regions and independently searches for similar panels and strips in each batch of up to 12 figures. 先点「AI 深度」，选择 PDF，在本地初筛完成后粘贴自己的 Gemini API 密钥，核对请求次数并点击「发送复核」。从快速切到深度时，会复用已完成的复核。即使模型未指出位置，深度模式也会在每批组图内另查分图、条带及镜像。低分匹配需要逐一核图。

The three type cutoffs are 0.89 for strips, 0.92 for panels and local matches, and 0.97 for whole images. New deep panel matches with edge and residual correlation both at least 0.80 use a separate adjustable cutoff starting at 0.80. Turning off type cutoffs applies one threshold to all matches.

新增的深度分图候选如同时通过边缘与残差检查（两项相关系数均 ≥ 0.80），会使用独立的深度阈值，初值为 0.80。关闭「按类型设置」后，统一阈值对所有匹配生效。这些数值是开发样本上的试用起点。即使模型判断为时间序列，多处细节和周边纹理都高度一致时也会保留提示。请回原文看组别、时间点和共用对照。

New in 0.15 / 已知随机序列核查

- Open “Try a simulated series” to compare a strict run with a single changed cell. Each of the 60 reference series now covers the first 1,024 draws. A separate section marks one discrepancy inside an otherwise matching run. Expand it to inspect the observed value and the estimate side by side.
- 点击「试用模拟数据」，对照原始列和只改了一个正负号的列。新版分别列出「严格吻合」与「仅一处不符」。后者要求连续 15–512 项、仅一处超差、该处前后各至少 5 项吻合。两类提示可以覆盖同一段数据，请勿把计数相加。

- Choose “Try a simulated series” or open a CSV, TSV or .xlsx attachment. A local comparison against 60 reference series checks for at least 12 consecutive high-precision numbers. Open the result to see original cells, fitted values, validation values and errors. Excel workbooks run only this check. [Method and limits](beforeyoucite/STATISTICS.md)
- 点击「试用模拟数据」，或直接拖入补充数据表。保留原顺序和小数精度。可展开每条结果，前 5 个值用于拟合，随后至少 7 个值逐项核对。Excel 工作簿仅核查序列。粘贴和 CSV、TSV 仍支持原有统计检查。
- 核对方法和图注。模拟、绘图抖动和插补都可能用到随机数。命中不能单独证明造假，未命中也不能证明真实。此项完全离线，四种图片模式下使用相同的参考库。导出的报告包括命中的单元格和原值。

 The hosted app cannot read your Windows environment variables. Enter your own key only in a trusted copy. The app clears the field on submission. Requests use your Google project quota and may incur charges. Avoid confidential material. [Key management](https://aistudio.google.com/apikey) · [Pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Data terms](https://ai.google.dev/gemini-api/terms)

网页无法读取 Windows 环境变量。两个 AI 模式都需要手动确认发送，使用自己的 Google 项目额度，付费项目可能产生费用。快速模式会把候选图片裁剪和可用图注片段发送给 Google，深度模式还会发送完整提取图，可能包含整页扫描图片。不要发送未公开或敏感资料。两种本地模式均可离线完成检查。

Other checks / 其他核查

- Open the paste panel and click “Try a correlation matrix”. Use CSV or TSV with matching labels for your own matrix. The reader checks ranges, symmetry and some joint constraints, allowing for rounding. Expand Table checks to inspect the evidence. [Statistical methods](beforeyoucite/STATISTICS.md)
- 展开「粘贴数据或统计结果」，点击「试用相关矩阵」。请先核实每对相关系数使用的样本是否相同。支持带相同行列名的 2–64 变量矩阵。可用结构化数据检查完全重复的数值和重复行。也可粘贴 r=.50, p=.20, n=20，按普通 Pearson 相关复算。矩阵检查和重复记录检查不解析 PDF 正文。
- The flow reader looks for related profiles in framed filled histograms or isolated dots in sparse plots. A high profile correlation can occur with shared controls. Inspect group labels and the original files. [Evaluation and limitations](beforeyoucite/BENCHMARK.md)
- 流式图提示只适用于部分有边框的实心直方图和稀疏散点图。分数比较轮廓或点云密度，不表示造假概率，也没有复算门内百分比。请结合原图、组别和共用对照核对。

Getting started

1. Open the checker in a recent desktop Chrome or Edge browser. Click “Try a demo” to see a flipped region and a rotated copy. Switch languages in the top bar.
2. Choose a folder or select PDF, PNG, JPEG, WebP, UTF-8 TXT, CSV, TSV and XLSX files. Switch on Statistics only to skip image matching. You can also paste text or spreadsheet columns. Each scan replaces the previous results.
3. Check coverage first. Open “Inspect panel boundaries” to see which rectangular regions were compared. Files without usable images can still have extractable text. Remaining files may still contain unsupported figures.
4. Start at 0.92. Lower the cutoff to see weaker matches. Compare the highlighted areas with the blend slider and check captions, control groups, credits and corrections in the source papers.
5. Mark reviewed pairs and export a portable, interactive HTML report before closing the page. To run without an internet connection, choose “Save offline app” and open that file locally.

Image screening / 图片初筛

- v0.10.0 keeps 0.92 as the uniform cutoff. After scanning, select “Set by type” to try 0.89 for strips, 0.92 for panels and local matches, and 0.97 for whole images. Each can be adjusted separately. Review lower-priority matches to check what was folded away. See the [paired PDF evaluation](beforeyoucite/BENCHMARK.md).
- v0.10.0 默认使用统一阈值 0.92。扫描后选择「按类型设置」，可分别调整条带、分图与局部、整图的阈值。勾选「同时显示」可找回被折叠的相似区域及原因。程序会排除同一 PDF 多页重复的部分页眉、页脚与半透明水印，数量见「逐份查看检查范围」。遇到可疑漏读时，可单独导入原始图片核对。

Statistics / 统计复核

- In v0.9.0, open Table alerts to inspect descriptive statistics. A result covers one variable in one group. The app checks the reported order of available quantiles, mean against reported bounds and nonnegative SD. Use the demo or paste the example in [Statistics](beforeyoucite/STATISTICS.md).
- v0.9.0 reads selected split cells, paired mean and median rows, vertical statistics, and correlation matrices. Try Sample-complex.txt in the demo. Table alerts show which groups only support an SD sign check.
- 在「表格提示」里可查看变量、组号、页码和发生冲突的数值。v0.9.0 增加对均值和标准差同格、跨行数据、统计量纵排和部分相关矩阵的支持。试用示例中的 Sample-complex.txt 展示了中位数低于最小值的情况。只有均值和标准差时，只能检查标准差是否为负。未读出分组时，可把表头和各行一起粘贴，选择对应的分列方式。

- v0.7.0 adds filters and filename search to the app and exported report. Switch between English and Chinese in the header. The app remembers the language locally when storage is available. Reports open in the language used at export. Filters only affect the view. An export always includes the full batch.
- 点击概览数字可以只看数值不符、待核实方法、相容结果、表格提示或尾数集中。右上角可中英文切换，文件名和原文摘录保持原样。筛选不会删掉记录，导出仍包含整批结果。没有读到公式的文件请回到「所有文件」查看。

- v0.6.0 compares two-sided and directional p-values for t, r and Z. Method questions are listed separately from numeric inconsistencies. A matching alternative alone does not identify the intended test.
- 新版分别列出「数值不符」和「待核实方法」。单侧能解释原值时，请先核对论文方法、方向及多重比较校正。方法线索中的页码只供定位。待核实项仍需人工阅读。

- Select a decimal ending to see the printed numbers with page or line references. By default, a group needs at least 20 numbers and at least 20% sharing the last two digits across three or more distinct values to receive a prompt. Inspect all endings even below the threshold. These starting values have no calibrated error rate.
- 默认按文件、小数位数和百分号分组，CSV / TSV 还按列分开。末尾可选 1–4 位，保留末尾零。例子中 3.72 与 3.720 分属不同精度。每个尾数可展开查看原数。阈值影响提示，不隐藏其他尾数。
- 新版默认至少 3 个不同数值共享尾数才重点提示。调整「最少不同数值」至 1 可恢复旧版提示规则。固定数值仍会显示在分布中。
- PDF 使用文字层，不做图像 OCR。可恢复部分数学字体、识别带 N 的 χ² 和科学计数法、尝试连接相邻页的统计量与 p 值。跨页或自由度修复请回原文核对。不同页的数值可能来自不同变量，重复陈述、固定步长和取整也会造成集中。请把同一变量的数据粘贴到普通文本框单独检查，多列请选制表符或逗号分列。
- 统计复算支持 F(2, 57) = 3.00, p = .003 等表达式，也可直接粘贴 n = 20, M = 3.47 或 n = 30, 43.8% 复核整数总分或人数。只有在样本量正确、没有加权且每人一个整数评分时，才适用这项均值检查。百分比须使用实际分母。
- 表格复核可核对人数、百分比、均值变化、不同分组下的总体均值和部分区间上下限。请确认分母、失访、分组及配对关系。只支持部分布局。粘贴带列名的 CSV 可用 count,n,percent,baseline,final,change 或 人数,样本量,百分比,初始,最终,差值。
- 通过 α 选择显著性水平。数值不符时请核对单侧检验、多重比较校正和文字抽取错误。未能识别的表达式不会参与复算。尾数集中或数值不符都不能证明造假。

[查看统计实测和局限](beforeyoucite/STATISTICS.md)

图片使用提示

- v0.3 增加了自动分图。试用示例中的 Sample-C 是一对镜像条带。「查看自动分图边界」显示程序选中的区域和编号，编号与论文中的字母无关。橙框标明参与评分的内区。条带形状相似、共用对照和重复排版都可能导致提示。
- 即使没有识别到独立分图，原有整图和局部检查仍会运行。紧贴的分图、深色背景、细小和低对比度条带仍可能漏检。可查看[测试方法与漏检清单](beforeyoucite/BENCHMARK.md)。

- 局部检查按四种尺度寻找局部重叠，支持镜像和每隔 15° 的旋转。每组局部线索需要至少两处位置能按同一种变换对齐。用「核对位置」逐个查看，拖动 A / B 滑块比较，点击原图预览可放大。
- 橙框标出实际抽样的小块。每组按最高分排序，其他位置的分数可能低于滑块阈值。相同分图可能出现多条线索。
- 「保存离线版」下载的是空白工具。「导出报告」保存本次检查的文件名、配对图片预览、分数、复核标记、提取的数字、统计表达式和参数，也包括目前被阈值隐藏的候选。请妥善保管未发表材料的报告。
- 默认 0.92 是方便上手的起点。相关系数不代表造假概率。合法共用对照、重复图表模板或同一数据集的多次展示也可能匹配。
- 只检查可提取的位图。蛋白条带、平滑色块、小图、矢量图、部分扫描件、缩放过的局部以及受密码保护的文档可能无法检查。没有提示不代表论文可靠。

Privacy and scope

Local analysis and statistics run in the browser. Opening the hosted version requests the app from GitHub Pages. No model traffic occurs until you explicitly send an AI review. The app sends selected images and caption text directly to Google and does not persist the key. Language preference may be saved. Exports include matched images and review results. This tool cannot verify a paper's claims or assess intent.

[Technical notes, limitations and development](beforeyoucite/README.md) · [License for the BeforeYouCite code](beforeyoucite/LICENSE)

This repository also serves an older site at its root. The BeforeYouCite license applies only to the new tool and its documentation.
