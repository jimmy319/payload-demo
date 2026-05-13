# Category Menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a 2-level category navigation bar to each tenant's frontend, with a dynamic category archive page at `/[tenant]/[locale]/categories/[slug]`.

**Architecture:** A new `<CategoryNav>` server component is rendered by the tenant+locale layout as a sibling of `<Header>`. It fetches categories once per request via `getCachedTenantCategoriesTree` (mirrors the existing `getCachedTenantGlobal` pattern with `unstable_cache`), builds a 2-level tree server-side (filtering deeper nesting), and hands it to a client component for hover-dropdown / accordion interaction. Category archive route reuses the existing `<CollectionArchive>`, breadcrumbs from `nestedDocsPlugin`, and minimal inline pagination via query string.

**Tech Stack:** Payload v3.84.1, Next.js 16 App Router, React 19, Tailwind v4, Vitest (int tests), Playwright (e2e). Existing `slugField()`, `nestedDocsPlugin`, multi-tenant plugin already configured.

**Spec:** `docs/superpowers/specs/2026-05-13-category-menu-design.md`

---

## File Structure

**Create:**
- `src/CategoryNav/Component.tsx` — server component, fetches tree, renders `<CategoryNavClient>`
- `src/CategoryNav/Component.client.tsx` — `'use client'`, hover dropdown + mobile accordion
- `src/CategoryNav/types.ts` — `CategoryTreeNode` type
- `src/CategoryNav/buildCategoryTree.ts` — pure function: flat list → 2-level tree
- `src/utilities/getTenantCategoriesTree.ts` — Payload query + tree assembly, `unstable_cache`-wrapped
- `src/app/(frontend)/[tenant]/[locale]/categories/[slug]/page.tsx` — archive route
- `tests/int/buildCategoryTree.int.spec.ts` — unit test for pure tree builder
- `tests/int/categories-tenant-uniqueness.int.spec.ts` — verifies compound index works
- `tests/e2e/category-menu.e2e.spec.ts` — Playwright e2e for nav + archive routing

**Modify:**
- `src/collections/Categories.ts` — slugField options, add `order` field, add compound index
- `src/app/(frontend)/[tenant]/[locale]/layout.tsx` — render `<CategoryNav>` after `<Header>`

**Not touched:** `src/components/Pagination/index.tsx` (has hardcoded `/posts/page/...` paths from template; we use inline query-string pagination in the archive instead — see Task 8).

---

## Task 1: Update Categories collection schema

**Files:**
- Modify: `src/collections/Categories.ts`

- [ ] **Step 1: Update Categories.ts to pass `disableUnique`, add `order`, add compound index**

Replace the entire file with:

```ts
import type { CollectionConfig } from 'payload'

import { anyone } from '../access/anyone'
import { authenticated } from '../access/authenticated'
import { slugField } from 'payload'

export const Categories: CollectionConfig = {
  slug: 'categories',
  access: {
    create: authenticated,
    delete: authenticated,
    read: anyone,
    update: authenticated,
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'parent', 'order', 'slug'],
  },
  indexes: [
    {
      fields: ['tenant', 'slug'],
      unique: true,
    },
  ],
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      localized: true,
    },
    {
      name: 'order',
      type: 'number',
      admin: {
        description: 'Sort order within siblings (ascending; empty sorts last).',
        position: 'sidebar',
      },
    },
    slugField({
      position: undefined,
      disableUnique: true,
    }),
  ],
}
```

Notes:
- `disableUnique: true` removes the global unique index on `slug` so multi-tenant works.
- `indexes` adds a compound unique index on `(tenant, slug)` — the `tenant` field is added by the multi-tenant plugin at runtime, so this index name is valid by the time Mongoose builds indexes.
- `defaultColumns` is a small admin UX improvement for visibility.

- [ ] **Step 2: Regenerate payload types**

Run:
```bash
pnpm generate:types
```

Expected: `src/payload-types.ts` updates; `Category` interface gains `order?: number | null`. No errors.

- [ ] **Step 3: Restart dev server to apply new index (if running)**

If dev is running, stop and restart:
```bash
pnpm dev
```

Expected: Mongoose creates the new compound index. Watch logs for index creation; no errors.

- [ ] **Step 4: Commit**

```bash
git add src/collections/Categories.ts src/payload-types.ts
git commit -m "Add order field and tenant-scoped slug uniqueness to Categories"
```

---

## Task 2: Verify tenant-scoped slug uniqueness with int test

**Files:**
- Create: `tests/int/categories-tenant-uniqueness.int.spec.ts`

- [ ] **Step 1: Write the failing test**

Create `tests/int/categories-tenant-uniqueness.int.spec.ts`:

```ts
import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Categories tenant-scoped slug uniqueness', () => {
  beforeAll(async () => {
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })

  it('allows the same slug across different tenants', async () => {
    const tenantA = await payload.create({
      collection: 'tenants',
      data: { name: 'Unique Test A', slug: `uniq-a-${Date.now()}` },
    })
    const tenantB = await payload.create({
      collection: 'tenants',
      data: { name: 'Unique Test B', slug: `uniq-b-${Date.now()}` },
    })

    const slug = `news-${Date.now()}`

    const inA = await payload.create({
      collection: 'categories',
      data: { title: 'News', slug, tenant: tenantA.id },
    })
    const inB = await payload.create({
      collection: 'categories',
      data: { title: 'News', slug, tenant: tenantB.id },
    })

    expect(inA.slug).toBe(slug)
    expect(inB.slug).toBe(slug)

    await payload.delete({ collection: 'categories', id: inA.id })
    await payload.delete({ collection: 'categories', id: inB.id })
    await payload.delete({ collection: 'tenants', id: tenantA.id })
    await payload.delete({ collection: 'tenants', id: tenantB.id })
  })

  it('rejects duplicate slug within the same tenant', async () => {
    const tenant = await payload.create({
      collection: 'tenants',
      data: { name: 'Dup Test', slug: `dup-${Date.now()}` },
    })
    const slug = `repeat-${Date.now()}`

    const first = await payload.create({
      collection: 'categories',
      data: { title: 'First', slug, tenant: tenant.id },
    })

    await expect(
      payload.create({
        collection: 'categories',
        data: { title: 'Second', slug, tenant: tenant.id },
      }),
    ).rejects.toThrow()

    await payload.delete({ collection: 'categories', id: first.id })
    await payload.delete({ collection: 'tenants', id: tenant.id })
  })
})
```

- [ ] **Step 2: Run test**

Run:
```bash
pnpm test:int tests/int/categories-tenant-uniqueness.int.spec.ts
```

Expected: PASS for both cases. If the duplicate case throws via Mongoose error rather than a Payload validation error, that's still a pass — we just need the second create to reject.

If the test passes on first run because the index was created in Task 1, great. If it fails because the index isn't built yet (rare), restart dev/server connection and rerun.

- [ ] **Step 3: Commit**

```bash
git add tests/int/categories-tenant-uniqueness.int.spec.ts
git commit -m "Add int test for tenant-scoped category slug uniqueness"
```

---

## Task 3: Create CategoryTreeNode type

**Files:**
- Create: `src/CategoryNav/types.ts`

- [ ] **Step 1: Create the type file**

Create `src/CategoryNav/types.ts`:

```ts
export type CategoryTreeNode = {
  id: string
  title: string
  slug: string
  href: string
  children: CategoryTreeNode[]
}
```

- [ ] **Step 2: Commit**

```bash
git add src/CategoryNav/types.ts
git commit -m "Add CategoryTreeNode type"
```

---

## Task 4: Pure tree builder + unit test (TDD)

**Files:**
- Create: `tests/int/buildCategoryTree.int.spec.ts`
- Create: `src/CategoryNav/buildCategoryTree.ts`

- [ ] **Step 1: Write the failing test**

Create `tests/int/buildCategoryTree.int.spec.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { buildCategoryTree, type FlatCategory } from '@/CategoryNav/buildCategoryTree'

const hrefFor = (slug: string) => `/acme/zh-TW/categories/${slug}`

describe('buildCategoryTree', () => {
  it('returns empty array when input is empty', () => {
    expect(buildCategoryTree([], hrefFor)).toEqual([])
  })

  it('builds a 2-level tree from a flat list', () => {
    const flat: FlatCategory[] = [
      { id: 'p1', title: 'Parent 1', slug: 'p1', parentId: null, order: 1 },
      { id: 'c1', title: 'Child 1', slug: 'c1', parentId: 'p1', order: 1 },
      { id: 'c2', title: 'Child 2', slug: 'c2', parentId: 'p1', order: 2 },
      { id: 'p2', title: 'Parent 2', slug: 'p2', parentId: null, order: 2 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.id)).toEqual(['p1', 'p2'])
    expect(tree[0].children.map((n) => n.id)).toEqual(['c1', 'c2'])
    expect(tree[1].children).toEqual([])
    expect(tree[0].href).toBe('/acme/zh-TW/categories/p1')
    expect(tree[0].children[0].href).toBe('/acme/zh-TW/categories/c1')
  })

  it('sorts siblings by order ascending; null order sorts last', () => {
    const flat: FlatCategory[] = [
      { id: 'a', title: 'A', slug: 'a', parentId: null, order: null },
      { id: 'b', title: 'B', slug: 'b', parentId: null, order: 1 },
      { id: 'c', title: 'C', slug: 'c', parentId: null, order: 3 },
      { id: 'd', title: 'D', slug: 'd', parentId: null, order: 2 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.id)).toEqual(['b', 'd', 'c', 'a'])
  })

  it('breaks order ties by title ascending', () => {
    const flat: FlatCategory[] = [
      { id: 'x', title: 'Banana', slug: 'x', parentId: null, order: 1 },
      { id: 'y', title: 'Apple', slug: 'y', parentId: null, order: 1 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.title)).toEqual(['Apple', 'Banana'])
  })

  it('filters out categories deeper than 2 levels', () => {
    const flat: FlatCategory[] = [
      { id: 'p', title: 'P', slug: 'p', parentId: null, order: 1 },
      { id: 'c', title: 'C', slug: 'c', parentId: 'p', order: 1 },
      { id: 'g', title: 'G (3rd level)', slug: 'g', parentId: 'c', order: 1 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree[0].children.map((n) => n.id)).toEqual(['c'])
    expect(tree[0].children[0].children).toEqual([])
  })

  it('drops orphans whose parent is missing from input', () => {
    const flat: FlatCategory[] = [
      { id: 'p', title: 'P', slug: 'p', parentId: null, order: 1 },
      { id: 'orphan', title: 'O', slug: 'o', parentId: 'missing', order: 1 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.id)).toEqual(['p'])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run:
```bash
pnpm test:int tests/int/buildCategoryTree.int.spec.ts
```

Expected: FAIL — module `@/CategoryNav/buildCategoryTree` not found.

- [ ] **Step 3: Implement the tree builder**

Create `src/CategoryNav/buildCategoryTree.ts`:

```ts
import type { CategoryTreeNode } from './types'

export type FlatCategory = {
  id: string
  title: string
  slug: string
  parentId: string | null
  order: number | null
}

type HrefBuilder = (slug: string) => string

const compareSiblings = (a: FlatCategory, b: FlatCategory): number => {
  const ao = a.order
  const bo = b.order
  if (ao !== null && bo !== null && ao !== bo) return ao - bo
  if (ao !== null && bo === null) return -1
  if (ao === null && bo !== null) return 1
  return a.title.localeCompare(b.title)
}

export const buildCategoryTree = (
  flat: FlatCategory[],
  hrefFor: HrefBuilder,
): CategoryTreeNode[] => {
  const byId = new Map(flat.map((c) => [c.id, c]))
  const topLevel = flat.filter((c) => c.parentId === null).sort(compareSiblings)

  return topLevel.map((parent) => {
    const children = flat
      .filter((c) => c.parentId === parent.id && byId.has(parent.id))
      .sort(compareSiblings)
      .map((child) => ({
        id: child.id,
        title: child.title,
        slug: child.slug,
        href: hrefFor(child.slug),
        children: [],
      }))

    return {
      id: parent.id,
      title: parent.title,
      slug: parent.slug,
      href: hrefFor(parent.slug),
      children,
    }
  })
}
```

- [ ] **Step 4: Run test to verify it passes**

Run:
```bash
pnpm test:int tests/int/buildCategoryTree.int.spec.ts
```

Expected: PASS — all 6 cases.

- [ ] **Step 5: Commit**

```bash
git add src/CategoryNav/buildCategoryTree.ts tests/int/buildCategoryTree.int.spec.ts
git commit -m "Add pure buildCategoryTree with 2-level filter, order, and orphan handling"
```

---

## Task 5: getTenantCategoriesTree utility

**Files:**
- Create: `src/utilities/getTenantCategoriesTree.ts`

- [ ] **Step 1: Implement the cached fetcher**

Create `src/utilities/getTenantCategoriesTree.ts`:

```ts
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { unstable_cache } from 'next/cache'

import { buildCategoryTree, type FlatCategory } from '@/CategoryNav/buildCategoryTree'
import type { CategoryTreeNode } from '@/CategoryNav/types'
import type { SupportedLocale } from '@/utilities/locales'

async function fetchTenantCategoriesTree(
  tenantSlug: string,
  tenantId: number | string,
  locale: SupportedLocale,
): Promise<CategoryTreeNode[]> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'categories',
    where: { tenant: { equals: tenantId } },
    limit: 500,
    depth: 0,
    locale,
    pagination: false,
    overrideAccess: true,
  })

  const flat: FlatCategory[] = result.docs.map((doc) => ({
    id: String(doc.id),
    title: doc.title,
    slug: doc.slug,
    parentId:
      doc.parent === null || doc.parent === undefined
        ? null
        : typeof doc.parent === 'string'
          ? doc.parent
          : String(doc.parent.id),
    order: typeof doc.order === 'number' ? doc.order : null,
  }))

  const hrefFor = (slug: string) => `/${tenantSlug}/${locale}/categories/${slug}`

  return buildCategoryTree(flat, hrefFor)
}

export const getCachedTenantCategoriesTree = (
  tenantSlug: string,
  tenantId: number | string,
  locale: SupportedLocale,
) =>
  unstable_cache(
    async () => fetchTenantCategoriesTree(tenantSlug, tenantId, locale),
    ['categories_tree', String(tenantId), locale],
    {
      tags: [`tenant_${tenantId}_categories_${locale}`, `categories_tree`],
    },
  )
```

Notes:
- `unstable_cache` with tag `tenant_${tenantId}_categories_${locale}` makes future invalidation possible (e.g., a `categories` collection hook can call `revalidateTag` on save).
- `depth: 0` because we only need `parent` as an id and `title/slug` are scalars.
- `limit: 500` is a hard cap suitable for a demo intranet; if real deployments grow past this, paginate or page through.

- [ ] **Step 2: Quick smoke check by importing in a temp script (optional)**

Skip if no Categories exist yet. If you want to sanity-check, the next task wires it into the layout where it'll be exercised in the browser.

- [ ] **Step 3: Commit**

```bash
git add src/utilities/getTenantCategoriesTree.ts
git commit -m "Add getCachedTenantCategoriesTree utility"
```

---

## Task 6: CategoryNav server component

**Files:**
- Create: `src/CategoryNav/Component.tsx`

- [ ] **Step 1: Create server component**

Create `src/CategoryNav/Component.tsx`:

```tsx
import React from 'react'

import { getCachedTenantCategoriesTree } from '@/utilities/getTenantCategoriesTree'
import type { SupportedLocale } from '@/utilities/locales'

import { CategoryNavClient } from './Component.client'

type Props = {
  tenantSlug: string
  tenantId: number | string
  locale: SupportedLocale
}

export async function CategoryNav({ tenantSlug, tenantId, locale }: Props) {
  const tree = await getCachedTenantCategoriesTree(tenantSlug, tenantId, locale)()

  if (tree.length === 0) return null

  return <CategoryNavClient tree={tree} />
}
```

- [ ] **Step 2: Commit (will be committed alongside the client component in Task 7)**

Skip individual commit; commit together with the client component below.

---

## Task 7: CategoryNav client component — initial render only

**Files:**
- Create: `src/CategoryNav/Component.client.tsx`

- [ ] **Step 1: Create client component with desktop hover dropdown**

Create `src/CategoryNav/Component.client.tsx`:

```tsx
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React, { useState } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'

import { cn } from '@/utilities/ui'
import type { CategoryTreeNode } from './types'

type Props = {
  tree: CategoryTreeNode[]
}

const isActive = (pathname: string, node: CategoryTreeNode): boolean => {
  if (pathname === node.href || pathname.startsWith(node.href + '/')) return true
  return node.children.some((c) => pathname === c.href || pathname.startsWith(c.href + '/'))
}

export const CategoryNavClient: React.FC<Props> = ({ tree }) => {
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))

  return (
    <nav
      aria-label="Categories"
      className="border-b border-border bg-background"
      data-testid="category-nav"
    >
      <div className="container">
        {/* Desktop */}
        <ul className="hidden md:flex gap-6 py-3">
          {tree.map((parent) => {
            const active = isActive(pathname, parent)
            const hasChildren = parent.children.length > 0
            return (
              <li key={parent.id} className="relative group">
                <Link
                  href={parent.href}
                  className={cn(
                    'inline-flex items-center gap-1 text-sm hover:text-primary',
                    active && 'text-primary font-medium',
                  )}
                >
                  {parent.title}
                  {hasChildren && <ChevronDown className="w-3 h-3" aria-hidden />}
                </Link>
                {hasChildren && (
                  <ul
                    className={cn(
                      'absolute left-0 top-full mt-0 min-w-[12rem] bg-background border border-border rounded-md shadow-md',
                      'opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity',
                      'z-30',
                    )}
                  >
                    {parent.children.map((child) => (
                      <li key={child.id}>
                        <Link
                          href={child.href}
                          className="block px-3 py-2 text-sm hover:bg-muted"
                        >
                          {child.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>

        {/* Mobile */}
        <div className="md:hidden py-2">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            aria-controls="category-nav-drawer"
            className="inline-flex items-center gap-2 text-sm"
          >
            {drawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            Categories
          </button>
          {drawerOpen && (
            <ul id="category-nav-drawer" className="mt-2 border-t border-border">
              {tree.map((parent) => {
                const hasChildren = parent.children.length > 0
                const isOpen = !!expanded[parent.id]
                return (
                  <li key={parent.id} className="border-b border-border">
                    <div className="flex items-stretch">
                      <Link
                        href={parent.href}
                        className="flex-1 py-3 text-sm"
                        onClick={() => setDrawerOpen(false)}
                      >
                        {parent.title}
                      </Link>
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => toggleExpanded(parent.id)}
                          aria-expanded={isOpen}
                          aria-label={`Toggle ${parent.title} children`}
                          className="px-3"
                        >
                          <ChevronDown
                            className={cn(
                              'w-4 h-4 transition-transform',
                              isOpen && 'rotate-180',
                            )}
                          />
                        </button>
                      )}
                    </div>
                    {hasChildren && isOpen && (
                      <ul className="pb-2 pl-4">
                        {parent.children.map((child) => (
                          <li key={child.id}>
                            <Link
                              href={child.href}
                              className="block py-2 text-sm"
                              onClick={() => setDrawerOpen(false)}
                            >
                              {child.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </nav>
  )
}
```

Notes:
- Desktop dropdown uses pure CSS `group-hover`. The dropdown sits at `top-full mt-0` (no gap) so the mouse doesn't lose hover between the parent and the dropdown panel.
- Mobile uses two distinct elements per parent row — `<Link>` (left) and `<button>` (right) — so the hit areas are unambiguous.
- `data-testid="category-nav"` exists for Playwright selectors in Task 11.

- [ ] **Step 2: Commit**

```bash
git add src/CategoryNav/Component.tsx src/CategoryNav/Component.client.tsx
git commit -m "Add CategoryNav server + client components"
```

---

## Task 8: Wire CategoryNav into the tenant+locale layout

**Files:**
- Modify: `src/app/(frontend)/[tenant]/[locale]/layout.tsx`

- [ ] **Step 1: Edit layout.tsx**

Replace contents of `src/app/(frontend)/[tenant]/[locale]/layout.tsx`:

```tsx
import { notFound } from 'next/navigation'
import React from 'react'

import { CategoryNav } from '@/CategoryNav/Component'
import { Footer } from '@/Footer/Component'
import { Header } from '@/Header/Component'
import { getTenantBySlug } from '@/utilities/getTenantBySlug'
import { isSupportedLocale } from '@/utilities/locales'

type Args = {
  children: React.ReactNode
  params: Promise<{
    tenant: string
    locale: string
  }>
}

export default async function TenantLocaleLayout({ children, params: paramsPromise }: Args) {
  const { tenant: tenantSlug, locale } = await paramsPromise

  if (!isSupportedLocale(locale)) {
    notFound()
  }

  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) {
    notFound()
  }

  return (
    <>
      <Header tenantId={tenant.id} locale={locale} />
      <CategoryNav tenantSlug={tenantSlug} tenantId={tenant.id} locale={locale} />
      {children}
      <Footer tenantId={tenant.id} locale={locale} />
    </>
  )
}
```

- [ ] **Step 2: Manual check in browser**

Start dev if not running:
```bash
pnpm dev
```

Open `http://localhost:3000/<some-tenant>/zh-TW` in a browser.

Expected:
- If the tenant has 0 categories: no second bar appears (CategoryNav returns null).
- If the tenant has categories: second bar appears below Header with top-level category links. Hover one with children to see dropdown.

If you have no test data, create a few categories in the admin (`http://localhost:3000/admin`) and refresh.

- [ ] **Step 3: Commit**

```bash
git add src/app/\(frontend\)/\[tenant\]/\[locale\]/layout.tsx
git commit -m "Render CategoryNav in tenant+locale layout"
```

---

## Task 9: Category archive route — happy path

**Files:**
- Create: `src/app/(frontend)/[tenant]/[locale]/categories/[slug]/page.tsx`

- [ ] **Step 1: Create the archive page**

Create the directories and file:

```bash
mkdir -p "src/app/(frontend)/[tenant]/[locale]/categories/[slug]"
```

Create `src/app/(frontend)/[tenant]/[locale]/categories/[slug]/page.tsx`:

```tsx
import type { Metadata } from 'next'
import Link from 'next/link'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { notFound } from 'next/navigation'
import React, { cache } from 'react'

import { CollectionArchive } from '@/components/CollectionArchive'
import { PageRange } from '@/components/PageRange'
import { getTenantBySlug } from '@/utilities/getTenantBySlug'
import { isSupportedLocale, type SupportedLocale } from '@/utilities/locales'

export const revalidate = 600

const POSTS_PER_PAGE = 12

type Args = {
  params: Promise<{ tenant: string; locale: string; slug: string }>
  searchParams: Promise<{ page?: string }>
}

const queryCategoryBySlug = cache(
  async (tenantId: number | string, slug: string, locale: SupportedLocale) => {
    const payload = await getPayload({ config: configPromise })
    const result = await payload.find({
      collection: 'categories',
      where: {
        and: [{ tenant: { equals: tenantId } }, { slug: { equals: slug } }],
      },
      limit: 1,
      depth: 1,
      locale,
      pagination: false,
      overrideAccess: true,
    })
    return result.docs[0] ?? null
  },
)

export default async function CategoryArchivePage({ params, searchParams }: Args) {
  const { tenant: tenantSlug, locale, slug } = await params
  const { page: pageParam } = await searchParams

  if (!isSupportedLocale(locale)) notFound()
  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) notFound()

  const decodedSlug = decodeURIComponent(slug)
  const category = await queryCategoryBySlug(tenant.id, decodedSlug, locale)
  if (!category) notFound()

  const pageNumber = Math.max(1, Number(pageParam) || 1)

  const payload = await getPayload({ config: configPromise })
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: POSTS_PER_PAGE,
    page: pageNumber,
    locale,
    overrideAccess: false,
    where: {
      and: [
        { tenant: { equals: tenant.id } },
        { categories: { in: [category.id] } },
      ],
    },
  })

  const basePath = `/${tenantSlug}/${locale}/categories/${decodedSlug}`
  const breadcrumbs = (category.breadcrumbs ?? []).filter(
    (b) => b.label && b.doc && (typeof b.doc === 'string' ? b.doc : b.doc.id) !== category.id,
  )

  return (
    <div className="pt-12 pb-16">
      <div className="container mb-6">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground mb-2">
            {breadcrumbs.map((b, i) => {
              const docId = typeof b.doc === 'string' ? b.doc : b.doc?.id
              return (
                <span key={b.id ?? docId ?? i}>
                  {b.label}
                  {i < breadcrumbs.length - 1 && <span className="mx-1">/</span>}
                </span>
              )
            })}
          </nav>
        )}
        <h1 className="text-3xl font-semibold">{category.title}</h1>
      </div>

      {posts.totalDocs > 0 ? (
        <>
          <div className="container mb-8">
            <PageRange
              collection="posts"
              currentPage={posts.page ?? 1}
              limit={POSTS_PER_PAGE}
              totalDocs={posts.totalDocs}
            />
          </div>

          <CollectionArchive posts={posts.docs} />

          {posts.totalPages > 1 && (
            <div className="container mt-8 flex justify-between text-sm">
              {pageNumber > 1 ? (
                <Link
                  href={`${basePath}${pageNumber - 1 === 1 ? '' : `?page=${pageNumber - 1}`}`}
                  className="hover:text-primary"
                >
                  ← Prev
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">
                Page {posts.page} of {posts.totalPages}
              </span>
              {pageNumber < posts.totalPages ? (
                <Link href={`${basePath}?page=${pageNumber + 1}`} className="hover:text-primary">
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </div>
          )}
        </>
      ) : (
        <div className="container py-12 text-center text-muted-foreground">
          {locale === 'zh-TW' ? '此分類目前沒有文章' : 'No posts in this category yet'}
        </div>
      )}
    </div>
  )
}

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { tenant: tenantSlug, locale, slug } = await params
  if (!isSupportedLocale(locale)) return {}
  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) return {}
  const category = await queryCategoryBySlug(tenant.id, decodeURIComponent(slug), locale)
  if (!category) return {}
  return { title: `${category.title} | ${tenant.name}` }
}
```

Notes:
- Inline `<Prev | page X of Y | Next>` pagination with `?page=N` query string — avoids the existing `Pagination` component, which hardcodes `/posts/page/...`.
- `revalidate = 600` matches the existing posts archive cadence.
- Empty state strings are inline locale-keyed (no Payload localization needed; demo-scale).
- Breadcrumbs from `nestedDocsPlugin`-populated `category.breadcrumbs`; we drop the entry for the current category itself.

- [ ] **Step 2: Manual check in browser**

In dev, navigate to:
```
http://localhost:3000/<tenant>/zh-TW/categories/<a-real-slug>
```

Expected:
- Renders the category title
- Posts that have this category tagged show up
- Pagination prev/next appears only when totalPages > 1
- Empty state appears when there are no posts

Try a bogus slug:
```
http://localhost:3000/<tenant>/zh-TW/categories/does-not-exist
```

Expected: 404 page.

- [ ] **Step 3: Commit**

```bash
git add "src/app/(frontend)/[tenant]/[locale]/categories"
git commit -m "Add category archive route with breadcrumbs and query-string pagination"
```

---

## Task 10: Playwright e2e for nav and archive routing

**Files:**
- Create: `tests/e2e/category-menu.e2e.spec.ts`

- [ ] **Step 1: Seed prerequisite — make sure the tenant has known categories**

Before running e2e, ensure your dev DB has at least one tenant (slug e.g. `acme`) with two categories: a parent and a child. Create them via admin if missing; record their slugs.

Use environment variables to keep the test portable:

```bash
export E2E_TENANT_SLUG=acme
export E2E_PARENT_SLUG=news
export E2E_CHILD_SLUG=announcements
```

- [ ] **Step 2: Write the failing test**

Create `tests/e2e/category-menu.e2e.spec.ts`:

```ts
import { test, expect } from '@playwright/test'

const TENANT = process.env.E2E_TENANT_SLUG ?? 'acme'
const PARENT = process.env.E2E_PARENT_SLUG ?? 'news'
const CHILD = process.env.E2E_CHILD_SLUG ?? 'announcements'

const baseURL = 'http://localhost:3000'

test.describe('Category menu', () => {
  test('renders nav bar below Header on a tenant page', async ({ page }) => {
    await page.goto(`${baseURL}/${TENANT}/zh-TW`)
    const nav = page.getByTestId('category-nav')
    await expect(nav).toBeVisible()
  })

  test('clicking a top-level category navigates to its archive', async ({ page }) => {
    await page.goto(`${baseURL}/${TENANT}/zh-TW`)
    const nav = page.getByTestId('category-nav')
    await nav.getByRole('link', { name: new RegExp(PARENT, 'i') }).first().click()
    await expect(page).toHaveURL(new RegExp(`/${TENANT}/zh-TW/categories/${PARENT}$`))
    await expect(page.locator('h1')).toBeVisible()
  })

  test('nonexistent category slug returns 404', async ({ page }) => {
    const response = await page.goto(
      `${baseURL}/${TENANT}/zh-TW/categories/definitely-not-a-real-slug-xyz`,
    )
    expect(response?.status()).toBe(404)
  })

  test('switching locale keeps the user on the same slug-based URL', async ({ page }) => {
    await page.goto(`${baseURL}/${TENANT}/zh-TW/categories/${PARENT}`)
    await page.goto(`${baseURL}/${TENANT}/en/categories/${PARENT}`)
    // No 404 — same slug, en locale
    await expect(page.locator('h1')).toBeVisible()
  })
})
```

- [ ] **Step 3: Run test to verify it passes**

In one terminal, ensure dev is running:
```bash
pnpm dev
```

In another:
```bash
pnpm test:e2e tests/e2e/category-menu.e2e.spec.ts
```

Expected: 4 tests PASS. If `clicking a top-level category` fails because the link is hidden in the mobile drawer on a small viewport, the playwright default is desktop so it should pick the desktop `<ul>`. If multiple matches confuse it, the `.first()` qualifier handles it.

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/category-menu.e2e.spec.ts
git commit -m "Add Playwright e2e for category menu + archive routing"
```

---

## Task 11: Manual verification checklist

These cover the scenarios from the spec §5.1 that aren't worth automating.

- [ ] **Step 1: Run dev and walk through the checklist**

Run:
```bash
pnpm dev
```

In a browser, verify the following on a tenant that has at least 3 top-level categories with mixed `order` values, at least one parent with 2+ children, and at least one parent with 0 children:

| # | Scenario | Expected |
|---|---|---|
| 1 | Set `order` to 3, 1, 2 across siblings; reload | Nav bar renders in 1 → 2 → 3 order |
| 2 | Hover a parent that has children on desktop | Dropdown appears; leaves on mouse-out |
| 3 | Hover a parent with no children on desktop | No dropdown; the parent is a plain link |
| 4 | Click parent on desktop | Navigates to parent archive |
| 5 | Resize to mobile viewport, tap hamburger | Drawer opens |
| 6 | In mobile drawer, tap left half of a parent row | Navigates to parent archive |
| 7 | In mobile drawer, tap right-half chevron | Accordion expands to show children |
| 8 | Tap a child in mobile accordion | Navigates to child archive |
| 9 | Switch locale `zh-TW` ↔ `en` | Category titles update; URL slug unchanged |
| 10 | Switch tenant in URL | Nav reflects the other tenant's categories |
| 11 | Visit tenant with 0 categories | No nav bar rendered |
| 12 | Visit an archive with 0 posts | Empty-state message renders |
| 13 | Visit `/[tenant]/[locale]/categories/<3rd-level-slug>` directly | Archive loads (third-level category remains reachable by URL, just absent from nav) |

- [ ] **Step 2: If any case fails, file a follow-up task or fix inline**

Bug fixes belong in their own commit:
```bash
git add <files>
git commit -m "Fix category menu: <what>"
```

- [ ] **Step 3: Update memory once the feature is verified working**

After verification passes, update the in-flight memory:

Edit `/Users/chickenrice/.claude/projects/-Users-chickenrice-workspace-payload-demo/memory/project_category_menu.md` — flip status from "pending implementation plan" to "shipped on main 2026-05-14" with a one-line note pointing at the spec + plan.

---

## Self-review notes

**Spec coverage**:
- Decisions 1–10 from spec § "Decisions" → Tasks 1, 5–9, 11
- Architecture diagram → Tasks 5, 6, 7, 8
- Data model changes → Task 1
- CategoryTreeNode + buildCategoryTree → Tasks 3, 4
- Hover dropdown + accordion + split hit area → Task 7
- Empty states → Task 7 (null return) + Task 9 (zero posts)
- Edge cases (404, cross-tenant slug, 3rd level reachable) → Tasks 9, 10, 11
- Verification plan → Tasks 10 (automated subset) + 11 (manual)

**No placeholders**: all steps include either full code or exact commands; no "TODO", "TBD", "add error handling", or "similar to Task N" without code.

**Type consistency**: `CategoryTreeNode`, `FlatCategory`, `SupportedLocale` defined once and referenced consistently across Tasks 3–7.

**Deviations from spec**:
- Pagination uses inline `?page=N` query-string links instead of a `/page/N` route, because the existing `<Pagination>` component hardcodes `/posts/page/...` paths from the template (a known issue per `project_overview`'s TODO list). Building a query-string pagination is simpler and avoids touching that bug.
- `revalidate = 600` is applied (matches existing `posts/page/[pageNumber]/page.tsx`); spec didn't specify but this is the established cadence.
