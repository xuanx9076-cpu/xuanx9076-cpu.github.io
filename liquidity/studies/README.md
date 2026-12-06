# 流动性池 SVG 动效方案

在 `/svg-studio` 的「流动性池 · 50–55」预览六种方案。支持暂停、手机尺寸、深浅色和 SVG 下载。

| 编号 | 方案 | 文件名 |
| --- | --- | --- |
| 50 | 双币汇流 | confluence |
| 51 | 环形周转 | circulation |
| 52 | 错层蓄池 | reservoir |
| 53 | 双向交换 | exchange |
| 54 | 三币共池 | shared-pool |
| 55 | 连续流带 | flow-belt |

每种有 `-dark.svg` 和 `-light.svg` 两版，背景透明，viewBox 为 `0 0 520 390`。沿用理财币面、币边细齿、官方 BTC/ETH/FU 路径、材质配色与慢速循环。文件自带 CSS 动画，无外部资源依赖；可用 `<img>` 或内联 SVG。支持系统减少动态效果设置。

React 预览组件：`src/components/liquidity/LiquidityStudyArtwork.tsx`，参数为 `variant`（0–5）、`paused`、`light`。组件在不可见时自动暂停。正式流动性池图形保留原样，待选定方案后再接入。

修改源文件 `scripts/generate-liquidity-studies.mjs` 后运行 `node scripts/generate-liquidity-studies.mjs`，重新生成 SVG 与预览数据。
