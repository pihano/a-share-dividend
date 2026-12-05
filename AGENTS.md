# AGENTS.md — A 股分红雷达

全 A 股分红 / 股息率排行榜 + 「1 万元实际年分红」计算器。
Next.js 15 App Router（React 19，全服务端渲染）+ better-sqlite3 只读库，无客户端数据请求、无状态管理库、无 CSS 框架（单文件 `globals.css`）。

## 常用命令

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # 构建（同时是类型检查 + lint 门禁）
npx tsc --noEmit   # 快速类型检查
npm test           # vitest：纯函数 + SQL/JS 一致性
npm run data           # 重新抓全量数据 → data/stocks.db（Python3，仅标准库，~2 分钟）
npm run data:industry  # 只刷新行情/行业/PE/PB
```

有 vitest（`npm test`，只测纯函数与 SQL/JS 一致性），没有 ESLint / Prettier 配置。改动后以 `npm test` + `npx tsc --noEmit` + `npm run build` 为准；UI 改动请实际跑 `npm run dev` 看页面。

## 目录结构

```
src/app/page.tsx            榜单（筛选 / 表头排序 / 分页，全 GET 表单，无客户端 JS）
src/app/stock/[code]/page.tsx 个股详情 + 1 万元计算器 + 10 年分红柱状图 + 同业对比
src/app/compare/page.tsx    多股对比（最多 4 只，?codes=600519,000651）
src/app/about/page.tsx      口径说明
src/app/api/stocks/route.ts 榜单 JSON API
src/app/layout.tsx          顶栏 / 页脚 / 数据过期提示（meta.built_at > 7 天）
src/lib/db.ts               better-sqlite3 只读单例（globalThis 缓存，dev hot-reload 复用）
src/lib/query.ts            所有 SQL 与筛选/排序/分页逻辑 + 1 万元测算
src/lib/format.ts           money / pct / yi / pctSigned / yieldTone / dividendDropped
src/lib/lot-plan.ts         整手方案：1 万元 → 股数 / 成本 / 剩余 / 年分红（纯函数）
src/lib/url.ts              searchParams 规整与查询串拼接
src/components/             FilterBar / Pagination / Calculator / DividendChart / Compare*
scripts/fetch_data.py       全量数据管道（东财 datacenter + push2 + 腾讯/新浪兜底）
scripts/fetch_industry.py   行情行业轻量刷新
docs/schema.sql             表结构（与 fetch_data.py 里的 SCHEMA 字符串必须保持一致）
data/stocks.db              生成好的数据文件，前端只读
```

路径别名 `@/*` → `./src/*`。只在必要时加 `"use client"`：目前仅 `Calculator`、`NavLinks`、`Compare*`（localStorage 对比栏）是客户端组件，其余一律服务端渲染。

## 核心口径（改动前务必读懂）

```
每股分红(某财年) = Σ 该财年「实施分配」方案 每10股派息 ÷ 10    # 中期+年度自动合并，只累计 ASSIGN_PROGRESS=="实施分配"
3 年平均股息率   = (fy1+fy2+fy3 每股分红均值) ÷ 现价
财年窗口         = 今年的前 3 个完整财年，运行时由 date.today().year 推导，写死在 metrics.fy1/fy2/fy3
派息率           = 最新财年 dps ÷ 最新财年 EPS（EPS≤0 → NULL，前端显示「—」）
stable           = 3 年都分红 且 min(dps)/max(dps) ≥ 0.6
nofall（排除降息）= dps3 ≥ dps_avg3 × 0.7
1 万可买股数     = floor(10000 ÷ 股价 ÷ 100) × 100    # A 股整手，LOT=100
1 万年分红       = 可买股数 × 3 年每股分红均值        # 税前
银行基准         = 10000 × 0.95%（一年期定存）
```

硬性规则：

- 所有指标在 `scripts/fetch_data.py` 里预计算写入 `metrics` 表；页面/API 只读 `metrics`，**不要在查询时重算三年均值或股息率**（保证榜单、详情、API 三处数字一致）。
- 派息率只取最新财年。用三年 max 会被「利润接近 0 的年份」撑到几百倍，不可解读。
- 「1 万元方案」只在 `src/lib/lot-plan.ts` 实现；`SORT_SQL.annual` 用同一组常量，`query.test.ts` 对全表校验 SQL 与 JS 一致。
- 股价 > 100 元时 1 万元买不起一手 → 年分红 0 元是**正确结果**。详情页必须走 `Calculator` 的 `lots === 0` 分支给出「一手要多少钱」的提示，不要静默显示 0。
- 排序/筛选只能通过 `SORT_SQL` 白名单和参数化 SQL；页码、pageSize 在 `query.ts` 内收敛（pageSize ≤ 200）。
- 数值展示统一走 `src/lib/format.ts`（金额 2 位 + 千分位，百分比 2 位，缺失值 `—`）。
- 数据源是公开非官方接口（东财 / 腾讯 / 新浪），可能限流或改字段；抓取侧已有退避重试与多源兜底，改接口时保留这套结构。
- `metrics.yield3` / `payout_latest` 存的是**百分数 vs 小数**不一致：`yield3` 是百分数（5.32 = 5.32%），`payout_latest` 是小数（0.6 = 60%），过滤时 `pmax / 100` 换算。别混。
- DB 以 `{ readonly: true, fileMustExist: true }` 打开：`data/stocks.db` 缺失时页面必须能降级而不是 500（`layout.tsx` / `about` 已 try/catch，新页面照做）。

## 数据管道注意点

- 只保留 A 股前缀 `("60","00","30","68")`，剔除新三板 43/83/87/92。
- 每次 `build()` 会 `DROP` 全部表重建并 `VACUUM`，直接覆盖 `data/stocks.db`；这是刻意的（避免残留脏数据）。
- `docs/schema.sql` 与 `scripts/fetch_data.py` 中的 `SCHEMA` 是两份拷贝，改表结构时同时改，并保持 `meta` 里的 `built_at / fy_window / stock_count / div_count` 键名不变（前端读 `built_at`）。
- `.gitignore` 忽略 `data/*.db`，但仓库里实际带了 `data/stocks.db`；更新数据后要提交需 `git add -f data/stocks.db`。

## 设计系统

`src/app/globals.css`（~1900 行，无 Tailwind）顶部是全部设计变量：深色单画布、细线分组、琥珀色（`--scale`）只编码股息率高低、红色（`--risk`）只编码风险（ST / 降息 / 派息率过高 / 买不起一手）、蓝色（`--accent`）只用于焦点与当前选择。新增样式请复用变量与间距刻度（`--s1..--s8`），不要引入新色值或新字号体系；数字统一用 `--font-num` 等宽字体。

## 文案与可访问性

- 界面语言是中文，注释与提交信息也用中文；货币口径一律注明「税前」，并保留「不构成投资建议」类声明。
- 交互控件要有 `aria-label` / `aria-pressed` / `aria-sort` / `role`；纯展示图表 `aria-hidden` 并提供等价表格；表单用 `<label htmlFor>`。

## 本机环境（Windows）

Shell 是 PowerShell 5.1，不是 bash：命令按 PowerShell 语法写（`;` 串命令，`Get-ChildItem` / `Select-String` 等），不要用 `&&`、`export`、heredoc 这类 bash 写法。

已安装并可用：`node` / `npm`、`git`、`python`（`python3` 也可用，`npm run data` 直接可用）。

`gh` 已安装且登录（账号 `pihano`），但不在 PATH 上，需用完整路径 `"C:\Program Files\GitHub CLI\gh.exe"`。

## Agent skills

### Issue tracker

Issues and specs live in this repo's GitHub Issues (`pihano/a-share-dividend`). See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles map to labels of the same name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.
