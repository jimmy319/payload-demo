# Category Menu — Design Spec

**Date**: 2026-05-13
**Status**: Approved, pending implementation plan
**Scope**: Add a 2-level category menu to each tenant's frontend, with category archive pages.

## Context

`payload-demo` is a multi-tenant + i18n CMS demo on Payload v3.84.1, targeted at **internal department portals** (not public-facing). No SEO requirements.

The existing `categories` collection is tenant-aware, has `title` (localized), and `nestedDocsPlugin` already provides `parent` + `breadcrumbs` fields.

## Goal

Surface a 2-level category navigation on each tenant frontend so visitors can browse posts grouped by category. Each category gets an auto-generated archive page listing its posts.

## Decisions (from brainstorming)

| # | Question | Decision |
|---|---|---|
| 1 | Data source | Existing `categories` collection |
| 2 | Menu location | Standalone second horizontal bar below `<Header>` |
| 3 | Interaction | Hover dropdown (desktop) + accordion (mobile) |
| 4 | Click target | Dynamic category archive: `/[tenant]/[locale]/categories/[slug]` |
| 5 | Empty categories | Show all (empty parents and empty archives both visible) |
| 6 | Level / order | `parent` field determines level (>2 levels filtered out); new `order` number field for sibling order |
| 7 | Slug locale | Non-localized (single slug per category, shared across locales) |
| 8 | Inheritance | Parent archive shows only directly-tagged posts (no inheritance from children) |
| 9 | Desktop parent click | Goes to parent archive; hover shows children dropdown |
| 10 | Mobile parent | Split hit area — left half is link to parent archive, right half (icon) toggles accordion |

## Architecture

```
[tenant]/[locale]/layout.tsx (server)
 ├─ <Header />              (existing)
 └─ <CategoryNav tenantId locale />   (new)
       └─ getCachedTenantCategoriesTree(tenantId, locale)
              └─ <CategoryNavClient tree={...} />
```

- `CategoryNav` is a new server component, sibling of `<Header>`, rendered by the tenant+locale layout.
- Categories are fetched once per request via a React `cache()`-wrapped utility (mirrors `getCachedTenantGlobal`).
- Tree is built server-side: filter to ≤2 levels, sort by `order` ascending (nulls last).
- Server passes structured tree to client component; client handles hover/accordion interaction only.

## Data model changes

`src/collections/Categories.ts` — add two non-localized fields:

```ts
{
  name: 'slug',
  type: 'text',
  required: true,
  index: true,
  hooks: {
    beforeValidate: [/* see "Slug auto-fill rule" below; enforce tenant-scoped uniqueness */],
  },
  admin: { description: 'URL slug. Auto-filled if left blank; admin can override.' },
},
{
  name: 'order',
  type: 'number',
  admin: { description: 'Sort order within siblings (ascending; empty sorts last)' },
},
```

**Why a hook, not Payload `unique`**: multi-tenant plugin adds the `tenant` field, but Payload's `unique: true` is collection-global. Tenant-scoped uniqueness needs the hook to query `find({ tenant, slug, id != self })` and throw `ValidationError` on conflict.

**Why slug is not localized**: target audience is internal portals, no SEO; single slug per category means switching locale keeps the user on the same URL.

### Slug auto-fill rule

The `beforeValidate` hook runs when slug is empty:

1. Try `slugify(doc.title['en'])` (lowercase, ASCII, hyphens). If non-empty → use it.
2. Else try `slugify(doc.title['zh-TW'])`. Chinese characters survive slugify as-is in many libs but produce URL-encoded ugly slugs; only used if step 1 fails.
3. Else fall back to `category-{timestamp}` so save never blocks on an empty slug.

After fill (or if admin provided one), check `find({ tenant, slug, id != self }).limit(1)`; throw `ValidationError` on conflict and surface the message to admin UI.

Admins are expected to provide a sensible English slug in most cases; the auto-fill is a safety net, not the primary path.

**Existing fields unchanged**: `title` stays localized; `parent` and `breadcrumbs` continue to be managed by `nestedDocsPlugin`; `tenant` continues to be managed by multi-tenant plugin.

**Seed/migration**: `scripts/seed.ts` (if it creates categories) needs to populate slug. Existing dev-DB categories can be backfilled manually via admin (small dataset).

## Components

```
src/CategoryNav/
├── Component.tsx           # server component
├── Component.client.tsx    # 'use client'
└── types.ts                # CategoryTreeNode
src/utilities/
└── getTenantCategoriesTree.ts
```

### Tree type

```ts
type CategoryTreeNode = {
  id: string
  title: string         // already localized via Payload locale param
  slug: string
  href: string          // pre-built /[tenant]/[locale]/categories/[slug]
  children: CategoryTreeNode[]
}
```

`href` is built server-side so client never needs to know tenant/locale — it just renders `<Link href={node.href}>`.

### Desktop interaction (`md:` and up)

- Horizontal bar; each parent is a `<Link>` to that parent's archive
- Parent with children: CSS `:hover` reveals dropdown listing children (no JS hover state — avoids hydration mismatch)
- Parent without children: plain link, no dropdown
- Active state: parent shows active styling when current pathname matches it or any of its children

### Mobile interaction (below `md:` breakpoint)

- Bar is replaced with a hamburger button; tapping opens a full-width drawer
- Each parent row has split hit areas:
  - **Left half**: link to parent archive
  - **Right half**: chevron icon that toggles accordion of children
- Children are plain links to their archive
- Parent without children: right-half icon is hidden; only the left link is interactive

### Empty states

- Tenant has zero categories → `CategoryNav` server component returns `null`, layout simply doesn't render the bar
- Parent has zero children → no dropdown (desktop), no toggle icon (mobile); the parent link itself still works
- Archive has zero posts → handled by archive page (see below), not by nav

## Category archive route

`src/app/(frontend)/[tenant]/[locale]/categories/[slug]/page.tsx`

### Logic

1. Validate tenant + locale (reuse existing utilities used by pages/posts routes)
2. Find category by `{ tenant, slug }` — `notFound()` if missing
3. Query posts: `find({ tenant, categories: { contains: category.id } })`, paginated (limit 10 per page, matches existing posts archive Block)
4. Render

### Render

```
<Header />
<CategoryNav />
<main>
  <Breadcrumbs />              (parent → child for second-level categories; nothing for top-level)
  <h1>{category.title}</h1>
  {posts.length > 0
    ? <PostsList posts={...} /> + <Pagination />
    : <EmptyState />}
</main>
<Footer />
```

- **Reuse existing template components** for post cards / pagination if present (check `src/blocks/ArchiveBlock/` or similar during implementation); otherwise build a minimal title + excerpt + date card.
- **Breadcrumbs**: read from `category.breadcrumbs` (already populated by nestedDocsPlugin).

### Inheritance

Parent archive lists only posts directly tagged with the parent category. Children's posts are NOT included. This matches the user's mental model that the tag is the source of truth.

### Metadata

```ts
export async function generateMetadata({ params }) {
  return { title: `${category.title} | ${tenant.name}` }
}
```

No OG, no sitemap entry — internal portal, no SEO.

### Edge cases

- Invalid slug → `notFound()`
- Cross-tenant slug collision (slug exists in tenant A, URL hits tenant B) → query filters by tenant, naturally `notFound()`
- Locale fallback: follow same pattern as existing pages/posts routes (`zh-TW` is default fallback)
- Category exists with zero posts → render the empty state, not a 404

## Layout integration

`src/app/(frontend)/[tenant]/[locale]/layout.tsx`:

```tsx
<Header tenantId={tenant.id} locale={locale} />
<CategoryNav tenantId={tenant.id} locale={locale} />
{children}
```

No other layout files change.

## Verification plan

Run these on dev after implementation (no automated test suite in this demo):

| # | Scenario | Expected |
|---|---|---|
| 1 | Admin creates 3 top-level + 2 child categories with `order` values | Nav bar renders in `order` ascending; siblings sorted correctly |
| 2 | Hover a parent on desktop | Dropdown reveals children; leaves on mouse-out |
| 3 | Click parent on desktop | Navigates to parent archive |
| 4 | Click child on desktop | Navigates to child archive |
| 5 | Mobile viewport: tap hamburger → tap parent left half | Navigates to parent archive |
| 6 | Mobile: tap parent right-half icon | Accordion expands to show children |
| 7 | Switch locale zh-TW ↔ en | Category titles update; URL slug unchanged |
| 8 | Switch tenant | Nav shows that tenant's categories only |
| 9 | Tenant with zero categories | Nav bar does not render |
| 10 | Archive with zero posts | Empty state renders, not 404 |
| 11 | `/foo/zh-TW/categories/nonexistent` | 404 |
| 12 | Admin creates 3-level nesting (child has its own child) | Third level absent from nav; the third-level category page itself remains reachable via direct URL |

## Out of scope (YAGNI)

- Mega menu
- Sidebar layout
- Localized slugs
- Parent archive inheriting children's posts
- Levels beyond 2 in the nav
- Sitemap / OG / SEO mechanisms
- Tree drag-and-drop in admin (numeric `order` field is enough)

## Implementation order (coarse — refined in plan)

1. Schema changes: `slug`, `order`, beforeValidate hook
2. `getCachedTenantCategoriesTree` utility + types
3. `CategoryNav` server + client component (desktop first, then mobile)
4. Wire `<CategoryNav>` into `[tenant]/[locale]/layout.tsx`
5. Category archive route + breadcrumbs + pagination
6. Run verification checklist
