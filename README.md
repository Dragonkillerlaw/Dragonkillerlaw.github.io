BeforeYouCite · v0.3.0

[Open the checker / 打开工具](https://dragonkillerlaw.github.io/beforeyoucite/) · [Source and build instructions](beforeyoucite/) · [Offline HTML](https://github.com/Dragonkillerlaw/Dragonkillerlaw.github.io/raw/refs/heads/main/beforeyoucite/index.html)

Check figures before you build on them. BeforeYouCite is a free, local research tool for students working through a reading list. Find similar images, see where they came from, and decide which papers need a closer read.

把准备引用的 PDF 放进同一个文件夹，一次比较论文内部和不同论文之间的图片。点击「试用示例」可以先体验一次合成图片复核。无需账号、服务器、GPU 或 API 密钥。

Getting started

1. Open the checker in a recent desktop Chrome or Edge browser. Click “Try a demo” to see a flipped region and a rotated copy. Switch languages in the top bar.
2. Choose a folder or select PDF, PNG, JPEG and WebP files. Each scan replaces the previous results.
3. Check coverage first. Open “Inspect panel boundaries” to see which rectangular regions were compared. A file with no usable images has not been screened. Remaining files may still contain unsupported figures.
4. Start at 0.92. Lower the cutoff to see weaker matches. Compare the highlighted areas with the blend slider and check captions, control groups, credits and corrections in the source papers.
5. Mark reviewed pairs and export a portable, interactive HTML report before closing the page. To run without an internet connection, choose “Save offline app” and open that file locally.

使用提示

- v0.3 增加了自动分图。试用示例中的 Sample-C 是一对镜像条带。「查看自动分图边界」显示程序选中的区域和编号，编号与论文中的字母无关。橙框标明参与评分的内区。条带形状相似、共用对照和重复排版都可能导致提示。
- 即使没有识别到独立分图，原有整图和局部检查仍会运行。紧贴的分图、深色背景、细小和低对比度条带仍可能漏检。可查看[测试方法与漏检清单](beforeyoucite/BENCHMARK.md)。

- 局部检查按四种尺度寻找局部重叠，支持镜像和每隔 15° 的旋转。每组局部线索需要至少两处位置能按同一种变换对齐。用「核对位置」逐个查看，拖动 A / B 滑块比较，点击原图预览可放大。
- 橙框标出实际抽样的小块。每组按最高分排序，其他位置的分数可能低于滑块阈值。相同分图可能出现多条线索。
- 「保存离线版」下载的是空白工具。「导出报告」保存本次检查的文件名、配对图片预览、分数和复核标记，也包括目前被阈值隐藏的候选。请妥善保管未发表材料的报告。
- 默认 0.92 是方便上手的起点。相关系数不代表造假概率。合法共用对照、重复图表模板或同一数据集的多次展示也可能匹配。
- 只检查可提取的位图。蛋白条带、平滑色块、小图、矢量图、部分扫描件、缩放过的局部以及受密码保护的文档可能无法检查。没有提示不代表论文可靠。

Privacy and scope

Analysis happens in your browser. Opening the hosted version requests the app from GitHub Pages. Documents stay on your device. This version has no telemetry, external lookups or automatic persistent storage. The tool covers image similarity only. It cannot verify a paper's claims or assess intent.

[Technical notes, limitations and development](beforeyoucite/README.md) · [License for the BeforeYouCite code](beforeyoucite/LICENSE)

This repository also serves an older site at its root. The BeforeYouCite license applies only to the new tool and its documentation.
