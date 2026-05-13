import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { revalidatePath, revalidateTag } from 'next/cache'

import type { Page, Tenant } from '../../../payload-types'
import { supportedLocales } from '@/utilities/locales'

type PageWithTenant = Page & { tenant?: number | string | Tenant | null }

async function resolveTenantSlug(
  payload: Parameters<CollectionAfterChangeHook<Page>>[0]['req']['payload'],
  tenantRef: PageWithTenant['tenant'],
): Promise<string | null> {
  if (!tenantRef) return null
  if (typeof tenantRef === 'object') return (tenantRef as Tenant).slug ?? null
  const t = await payload.findByID({ collection: 'tenants', id: tenantRef, depth: 0 })
  return (t as Tenant | null)?.slug ?? null
}

function pathsFor(tenantSlug: string, slug: string): string[] {
  const segment = slug === 'home' ? '' : `/${slug}`
  return supportedLocales.map((loc) => `/${tenantSlug}/${loc}${segment}`)
}

export const revalidatePage: CollectionAfterChangeHook<Page> = async ({
  doc,
  previousDoc,
  req: { payload, context },
}) => {
  if (context.disableRevalidate) return doc

  const d = doc as PageWithTenant
  const tenantSlug = await resolveTenantSlug(payload, d.tenant)

  if (tenantSlug && doc._status === 'published') {
    for (const path of pathsFor(tenantSlug, doc.slug ?? 'home')) {
      payload.logger.info(`Revalidating page at path: ${path}`)
      revalidatePath(path)
    }
    revalidateTag('pages-sitemap', 'max')
  }

  if (tenantSlug && previousDoc?._status === 'published' && doc._status !== 'published') {
    for (const path of pathsFor(tenantSlug, previousDoc.slug ?? 'home')) {
      payload.logger.info(`Revalidating old page at path: ${path}`)
      revalidatePath(path)
    }
    revalidateTag('pages-sitemap', 'max')
  }

  return doc
}

export const revalidateDelete: CollectionAfterDeleteHook<Page> = async ({
  doc,
  req: { payload, context },
}) => {
  if (context.disableRevalidate) return doc
  const d = doc as PageWithTenant
  const tenantSlug = await resolveTenantSlug(payload, d.tenant)
  if (tenantSlug) {
    for (const path of pathsFor(tenantSlug, doc?.slug ?? 'home')) {
      revalidatePath(path)
    }
    revalidateTag('pages-sitemap', 'max')
  }
  return doc
}
