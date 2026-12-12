# Service Root Analysis

用于维护服务根因分析相关的代码和文档。

## 服务家异常分析与归因工作台

在仓库根目录运行以下命令，然后打开 [本地工作台](http://localhost:8765/index.html)。

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory public/ops
```

工作台使用模拟数据和固定归因结果。直接运行静态页面即可，无需 API 密钥。历史记录保存在当前浏览器，演示时请使用模拟材料。

## 演示与验收

- 选择「上门超时」并分析 DEMO-SVC-001。摘要显示网点漏派、当前阻塞与处理建议。关联材料按来源显示重点，展开联络中心可核对两次呼入和一次回拨，支持全部展开和收起。
- 选择「未上门原因待核」。仅重查 E08 时仍待核，补齐 E07 后生成新建议，可回看旧版本。
- 选择「完工状态冲突」，展开待核查事项，带入模拟回访记录并重新分析。运营可修正归因、登记依据或退回补证，确认后归档只读。
- 在批量盘点上传 [Excel 样表](public/ops/sample.xlsx) 或 [CSV 样表](public/ops/sample.csv)。预期 6 单有效、2 行复用、2 行失败。S006 首次模拟超时，可重试。
- 「核查场景」收录 42 个候选项，供评审取证方向。实际演示范围以页面提供的案例为准。

## 测试

使用 Node.js 24 在仓库根目录运行。修改行为前先补充回归用例并验证失败，实现后重跑。

```sh
node --test tests/unit/*.test.mjs
```

静态页面入口为 [index.html](public/ops/index.html)，模拟逻辑在 [model.mjs](public/ops/model.mjs)。[workbench.tsx](src/shared/attribution/workbench.tsx) 可供 React 宿主嵌入，宿主需将 public 目录映射到站点根路径。
