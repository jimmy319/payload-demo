# payload-demo

以 [Payload CMS v3](https://payloadcms.com/) 官方 website template 為起點、改造成 **multi-tenant + i18n** 的 CMS starter。每個 tenant 是一個獨立網站，子路徑 `/{tenant}/{locale}/...` 路由，預期使用情境是企業內部多部門 / 多事業群的官網平台。

> 預設不做 SEO 機制（sitemap per-tenant、localized slug 等），目標是內部入口網站。

---

## Tech Stack

| 層 | 工具 |
|---|---|
| CMS | Payload v3.84.1（stable，非 v4-beta） |
| Framework | Next.js 16 (App Router) |
| Runtime | React 19 |
| Database | MongoDB（透過 `@payloadcms/db-mongodb`） |
| Styling | Tailwind CSS v4 |
| Editor | Lexical（Payload 內建） |
| Tests | Vitest（整合）、Playwright（e2e） |

主要 Payload plugin：multi-tenant、nested-docs、SEO、search、form-builder、redirects。

---

## Features

### Multi-tenant

- `Tenants` collection 為核心；`Pages` / `Posts` / `Categories` / `Media` / `Forms` 都是 tenant-aware
- `Header` / `Footer` 從 GlobalConfig 改成 CollectionConfig + `isGlobal: true`，每個 tenant 一份
- 路由格式：`/{tenant-slug}/{locale}/...`（不靠網域解析）
- Users 透過 `tenantsArrayField` 多對多綁定 tenant，`super-admin` role 可跨 tenant
- Categories collection 用 compound index `(tenant, slug)` 確保 slug 在 tenant 內唯一、跨 tenant 可重複

### i18n（多語系）

- 預設 locales：`zh-TW`（繁體中文，default）、`en`（English）
- `defaultLocale` 與 `fallback` 都指向 `zh-TW`
- `Pages.title`、`Posts.title`、`Categories.title`、`Header.navItems`、Hero/Layout 區塊內容皆 localized
- Slug 故意 **不 localized**（內部入口、無 SEO 需求；locale 切換 URL 不變）

### Category Menu（2-level）

- 每個 tenant 頁面下方一條獨立 nav bar，顯示該 tenant 的 categories
- 桌面：CSS hover dropdown；行動：hamburger 抽屜 + accordion，parent 列分左右兩個 hit area（左連結、右展開）
- 動態 archive 頁：`/{tenant}/{locale}/categories/{slug}`，列出該 category 直接標到的 posts（不繼承 children）
- 第 3 層以上的 categories 不顯示在 nav，但 URL 可直接到達
- 用 `parent`（nested-docs 自動填）+ `order`（手動數字）控制層級與排序
- Server 端用 `unstable_cache` 包 tree fetch，admin 改 category 會透過 `revalidateTag` 即時更新

---

## Prerequisites

- Node 18.20.2+ 或 20.9.0+
- pnpm 9 或 10
- MongoDB（local 或 cloud；template 預設 local Docker `mongodb://127.0.0.1:27017/payload-demo`）

---

## Quick Start

```bash
# 1. Install
pnpm install

# 2. 設定 env
cp .env.example .env
# 編輯 .env，至少設好 DATABASE_URL 與 PAYLOAD_SECRET

# 3. （首次）跑 seed 建立 acme / globex 兩個示範 tenant + 預設管理員
pnpm tsx scripts/seed.ts

# 4. 啟動 dev
pnpm dev
```

打開：
- 前台：`http://localhost:3000/acme/zh-TW`、`http://localhost:3000/acme/en`、`http://localhost:3000/globex/zh-TW`
- Admin：`http://localhost:3000/admin`（預設 super-admin：`admin@example.com` / `Admin123!`，請改密碼）

### 想立刻看到 category menu 效果

```bash
pnpm tsx scripts/verify-category-menu.ts
```

會在 `acme` tenant 下 idempotent-seed 一組 2 層 categories（產品/手機/筆電、關於我們、最新消息）並印出測試 URL。

---

## Project Structure

```
src/
├── app/
│   ├── (frontend)/
│   │   └── [tenant]/[locale]/
│   │       ├── layout.tsx              # 渲染 Header + CategoryNav + Footer
│   │       ├── page.tsx                # tenant 首頁
│   │       ├── [slug]/                 # 動態 Page route
│   │       ├── posts/                  # Posts archive + detail
│   │       └── categories/[slug]/      # Category archive（feat/category-menu 新增）
│   └── (payload)/admin/                # Payload admin panel
├── collections/
│   ├── Categories.ts                   # tenant-scoped slug + order + breadcrumbs
│   ├── Pages/
│   ├── Posts/
│   ├── Tenants.ts
│   └── Users/
├── CategoryNav/                        # 2-level nav (feat/category-menu)
│   ├── Component.tsx                   # server component
│   ├── Component.client.tsx            # hover / accordion 互動
│   ├── buildCategoryTree.ts            # pure function（有 unit tests）
│   └── types.ts
├── Header/                             # tenant-scoped Header collection
├── Footer/                             # tenant-scoped Footer collection
├── plugins/index.ts                    # 所有 Payload plugins 設定
├── utilities/
│   ├── getTenantBySlug.ts
│   ├── getTenantGlobal.ts              # unstable_cache 包 Header/Footer
│   ├── getTenantCategoriesTree.ts      # unstable_cache 包 category tree
│   └── locales.ts                      # SupportedLocale / isSupportedLocale
└── payload.config.ts                   # localization、collections、plugins 註冊

scripts/
├── seed.ts                                            # 建立預設 tenant + admin
├── verify-category-menu.ts                            # 雙語 category 測試 fixtures
└── migrate-drop-categories-slug-index.ts              # 一次性 migration（見下）

docs/superpowers/                       # 設計文件
├── specs/2026-05-13-category-menu-design.md
└── plans/2026-05-14-category-menu.md

tests/
├── int/                                # Vitest 整合測試
└── e2e/                                # Playwright e2e
```

---

## Key Concepts

### Multi-tenant 怎麼隔離

- `multiTenantPlugin` 自動把 `tenant: relationship → tenants` 加到每個 tenant-aware collection
- 所有 query 都加 `where: { tenant: { equals: tenantId } }` filter
- `super-admin` role 可跨 tenant；一般 user 只能編輯 `tenantsArrayField` 內的 tenant 資料
- 路由解析：`[tenant]` segment 透過 `getTenantBySlug` 找 ObjectId，找不到就 404

### i18n 怎麼運作

- `payload.config.ts` 的 `localization` 設定 locales 與 fallback
- 欄位加 `localized: true` 後，每個 locale 各自存一份
- URL `/{tenant}/{locale}/...` 的 `[locale]` 被 layout 解析、傳給每個 server component 當 fetch 參數
- 未填的 locale 會 fallback 到 `defaultLocale`（zh-TW）

⚠️ **注意**：array 欄位（如 `Header.navItems`）的 `localized: true` 是整個 array 為單位，admin 要在每個 locale 各填一份；只填 zh-TW 的話，en 會 fallback 回 zh-TW 的內容（看起來像沒有翻譯）。

### Category Menu 怎麼用

1. Admin → Categories → 建 category，填中文 title、切到 en 補英文 title
2. 設 `order`（數字、小到大；空值排最後）
3. 要做子分類就在 `parent` 選一個現有 category（最多 2 層；超過會在 nav 隱藏）
4. 把 `Posts.categories` 標到對應 category，archive 頁就會列出該文章
5. 改完存檔後，前台立即更新（`revalidateCategories` hook 會 invalidate 對應 cache tag）

完整設計：`docs/superpowers/specs/2026-05-13-category-menu-design.md`

---

## Admin 常見作業

### 切換 tenant

Admin 左上有 tenant selector（multi-tenant plugin 提供）。super-admin 看得到全部，一般 user 只看得到 `tenantsArrayField` 裡綁定的。

### 切換編輯 locale

Admin 右上有 locale selector。記得：**每個 locale 都要存一次**才會有資料；單一 locale 編輯時其他 locale 預設沿用 fallback。

### 加新 tenant

```
Admin → Tenants → Create New
  name:  Acme Corp
  slug:  acme   # 路徑會變成 /acme/{locale}/...
```

建完之後立刻就能訪問 `/{slug}/zh-TW`，但首頁與 Header/Footer 都是空的，要進對應 collection 補資料。

### 加新 locale

修改 `src/payload.config.ts` 的 `localization.locales`，加入新的 `{ code, label }`。同時更新 `src/utilities/locales.ts` 的 `supportedLocales` 與 `defaultLocale`。改完跑 `pnpm generate:types` 重生型別、重啟 dev、把現有 localized 欄位在新 locale 裡補資料。

---

## Testing

```bash
# 全部（vitest int + playwright e2e）
pnpm test

# Vitest 整合（需 MongoDB 連得到）
pnpm test:int

# Playwright e2e（需要 dev 在跑、DB 有對應資料）
pnpm test:e2e
```

E2E 透過環境變數參數化測試資料：
```bash
E2E_TENANT_SLUG=acme E2E_PARENT_SLUG=products pnpm test:e2e tests/e2e/category-menu.e2e.spec.ts
```

---

## Migrations & Maintenance Scripts

### `scripts/migrate-drop-categories-slug-index.ts`

舊版（pre-Tenant-scoped-slug）的 dev DB 上有殘留的全域 `slug_1` unique index。新 schema 用 compound `(tenant, slug)`，但 Payload 不會自動刪舊 index。pull 完這個 repo 後跑一次（idempotent，safe to re-run）：

```bash
pnpm tsx scripts/migrate-drop-categories-slug-index.ts
```

### `scripts/verify-category-menu.ts`

Idempotent 雙語 category fixtures 種子，用於開發環境快速驗證 nav + archive 行為。

### `scripts/seed.ts`

初次安裝後跑，建立 `acme` / `globex` 兩個 demo tenants 與一組預設 super-admin。

---

## Known Limitations / TODO

- Next.js 16 已將 `middleware.ts` 改名為 `proxy.ts`（目前 dev 會 warn，但不影響功能）
- Header / Footer 內部分連結（`<Link href="/">`、`<Link href="/search">`）是硬編，沒走 `/{tenant}/{locale}/...`；admin 內也常被填成寫死的 custom URL
- Sitemap 還是平台級、沒拆 per-tenant
- `Forms` / `form-submissions` 是 tenant-aware，但欄位的 `localized: true` 沒手動加
- `/next/preview` route 沒帶 tenant context
- Category archive 的 breadcrumbs 顯示為純文字而非連結
- Playwright e2e 沒涵蓋 hover dropdown / mobile accordion 互動（純文字環境難測）
- 既有 `<Pagination>` component hardcode 走 `/posts/page/N` 路徑；category archive 改用 `?page=N` query string 避開這個 template 既有問題

---

## License

MIT（沿用上游 Payload template）
