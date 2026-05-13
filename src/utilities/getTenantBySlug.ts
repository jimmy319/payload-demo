import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { cache } from 'react'

import type { Tenant } from '@/payload-types'

export const getTenantBySlug = cache(async (slug: string): Promise<Tenant | null> => {
  const payload = await getPayload({ config: configPromise })
  const result = await payload.find({
    collection: 'tenants',
    where: { slug: { equals: slug } },
    limit: 1,
    pagination: false,
    overrideAccess: true,
  })
  return result.docs[0] ?? null
})

export const getAllTenants = cache(async (): Promise<Tenant[]> => {
  const payload = await getPayload({ config: configPromise })
  const result = await payload.find({
    collection: 'tenants',
    limit: 1000,
    pagination: false,
    overrideAccess: true,
  })
  return result.docs
})
