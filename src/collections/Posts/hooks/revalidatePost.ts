import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { revalidatePath, revalidateTag } from 'next/cache'

import type { Post, Tenant } from '../../../payload-types'
import { supportedLocales } from '@/utilities/locales'

type PostWithTenant = Post & { tenant?: number | string | Tenant | null }

async function resolveTenantSlug(
  payload: Parameters<CollectionAfterChangeHook<Post>>[0]['req']['payload'],
  tenantRef: PostWithTenant['tenant'],
): Promise<string | null> {
  if (!tenantRef) return null
  if (typeof tenantRef === 'object') return (tenantRef as Tenant).slug ?? null
  const t = await payload.findByID({ collection: 'tenants', id: tenantRef, depth: 0 })
  return (t as Tenant | null)?.slug ?? null
}

function pathsFor(tenantSlug: string, slug: string): string[] {
  return supportedLocales.map((loc) => `/${tenantSlug}/${loc}/posts/${slug}`)
}

export const revalidatePost: CollectionAfterChangeHook<Post> = async ({
  doc,
  previousDoc,
  req: { payload, context },
}) => {
  if (context.disableRevalidate) return doc

  const d = doc as PostWithTenant
  const tenantSlug = await resolveTenantSlug(payload, d.tenant)

  if (tenantSlug && doc._status === 'published' && doc.slug) {
    for (const path of pathsFor(tenantSlug, doc.slug)) {
      payload.logger.info(`Revalidating post at path: ${path}`)
      revalidatePath(path)
    }
    revalidateTag('posts-sitemap', 'max')
  }

  if (
    tenantSlug &&
    previousDoc?._status === 'published' &&
    doc._status !== 'published' &&
    previousDoc.slug
  ) {
    for (const path of pathsFor(tenantSlug, previousDoc.slug)) {
      payload.logger.info(`Revalidating old post at path: ${path}`)
      revalidatePath(path)
    }
    revalidateTag('posts-sitemap', 'max')
  }

  return doc
}

export const revalidateDelete: CollectionAfterDeleteHook<Post> = async ({
  doc,
  req: { payload, context },
}) => {
  if (context.disableRevalidate) return doc
  const d = doc as PostWithTenant
  const tenantSlug = await resolveTenantSlug(payload, d.tenant)
  if (tenantSlug && doc?.slug) {
    for (const path of pathsFor(tenantSlug, doc.slug)) {
      revalidatePath(path)
    }
    revalidateTag('posts-sitemap', 'max')
  }
  return doc
}
