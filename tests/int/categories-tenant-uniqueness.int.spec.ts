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
