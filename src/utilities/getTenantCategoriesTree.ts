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
