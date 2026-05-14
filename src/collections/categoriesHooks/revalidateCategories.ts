import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { revalidateTag } from 'next/cache'

import type { Category, Tenant } from '../../payload-types'
import { supportedLocales } from '@/utilities/locales'

function resolveTenantId(tenantRef: Category['tenant']): string | null {
  if (!tenantRef) return null
  if (typeof tenantRef === 'object') return String((tenantRef as Tenant).id)
  return String(tenantRef)
}

function revalidateCategoryTags(
  payload: Parameters<CollectionAfterChangeHook<Category>>[0]['req']['payload'],
  tenantId: string | null,
): void {
  try {
    revalidateTag('categories_tree', 'max')
    payload.logger.info(`Revalidating categories_tree`)

    if (!tenantId) return

    for (const locale of supportedLocales) {
      const tag = `tenant_${tenantId}_categories_${locale}`
      payload.logger.info(`Revalidating ${tag}`)
      revalidateTag(tag, 'max')
    }
  } catch (err) {
    // revalidateTag requires Next.js request context (App Router). Programmatic
    // Payload usage from scripts or background jobs runs outside that context;
    // tag invalidation is a no-op there, which is fine since no Next render cache exists.
    payload.logger.warn({ err }, 'revalidateTag skipped (outside Next request context)')
  }
}

export const revalidateCategories: CollectionAfterChangeHook<Category> = ({
  doc,
  req: { payload, context },
}) => {
  if (!context.disableRevalidate) {
    const tenantId = resolveTenantId(doc.tenant)
    revalidateCategoryTags(payload, tenantId)
  }

  return doc
}

export const revalidateCategoriesOnDelete: CollectionAfterDeleteHook<Category> = ({
  doc,
  req: { payload, context },
}) => {
  if (!context.disableRevalidate) {
    const tenantId = resolveTenantId(doc.tenant)
    revalidateCategoryTags(payload, tenantId)
  }

  return doc
}
