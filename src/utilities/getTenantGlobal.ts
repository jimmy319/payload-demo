import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { unstable_cache } from 'next/cache'

import type { Footer as FooterType, Header as HeaderType } from '@/payload-types'

type TenantGlobalMap = {
  header: HeaderType
  footer: FooterType
}

async function fetchTenantGlobal<T extends keyof TenantGlobalMap>(
  collection: T,
  tenantId: number | string,
  locale: string,
): Promise<TenantGlobalMap[T] | null> {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection,
    where: { tenant: { equals: tenantId } },
    limit: 1,
    depth: 1,
    locale: locale as 'zh-TW' | 'en',
    pagination: false,
    overrideAccess: true,
  })

  return (result.docs[0] as TenantGlobalMap[T] | undefined) ?? null
}

export const getCachedTenantGlobal = <T extends keyof TenantGlobalMap>(
  collection: T,
  tenantId: number | string,
  locale: string,
) =>
  unstable_cache(
    async () => fetchTenantGlobal(collection, tenantId, locale),
    [collection, String(tenantId), locale],
    {
      tags: [`tenant_${tenantId}_${collection}_${locale}`, `global_${collection}`],
    },
  )
