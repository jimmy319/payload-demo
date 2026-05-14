import 'dotenv/config'
import { getPayload } from 'payload'
import configPromise from '../src/payload.config'

async function ensureCategory(payload: any, data: {
  tenant: string
  title: string
  slug: string
  order?: number
  parentSlug?: string | null
}) {
  const existing = await payload.find({
    collection: 'categories',
    where: {
      and: [{ tenant: { equals: data.tenant } }, { slug: { equals: data.slug } }],
    },
    limit: 1,
    overrideAccess: true,
  })
  if (existing.docs[0]) return existing.docs[0]

  let parentId: string | undefined
  if (data.parentSlug) {
    const parent = await payload.find({
      collection: 'categories',
      where: {
        and: [{ tenant: { equals: data.tenant } }, { slug: { equals: data.parentSlug } }],
      },
      limit: 1,
      overrideAccess: true,
    })
    parentId = parent.docs[0]?.id
  }

  return payload.create({
    collection: 'categories',
    data: {
      tenant: data.tenant,
      title: data.title,
      slug: data.slug,
      generateSlug: false,
      ...(data.order !== undefined ? { order: data.order } : {}),
      ...(parentId ? { parent: parentId } : {}),
    },
    overrideAccess: true,
  })
}

async function main() {
  const payload = await getPayload({ config: await configPromise })

  const tenants = await payload.find({
    collection: 'tenants',
    limit: 50,
    overrideAccess: true,
  })

  // Prefer a tenant whose slug doesn't look like int-test residue
  const realTenants = tenants.docs.filter((t: any) =>
    !/^(uniq-[ab]|dup)-\d+$/.test(t.slug),
  )

  if (realTenants.length === 0) {
    console.error('No real tenants in DB. Run `pnpm tsx scripts/seed.ts` first.')
    process.exit(1)
  }

  const tenant = realTenants.find((t: any) => t.slug === 'acme') ?? realTenants[0]
  console.log(`Using tenant: slug=${tenant.slug} id=${tenant.id}\n`)

  // Build test fixture: 3 top-level (order 3,1,2) + 2 children of one + 1 grandchild
  await ensureCategory(payload, { tenant: String(tenant.id), title: 'News',     slug: 'news',     order: 3 })
  await ensureCategory(payload, { tenant: String(tenant.id), title: 'Products', slug: 'products', order: 1 })
  await ensureCategory(payload, { tenant: String(tenant.id), title: 'About',    slug: 'about',    order: 2 })
  await ensureCategory(payload, { tenant: String(tenant.id), title: 'Phones',   slug: 'phones',   order: 1, parentSlug: 'products' })
  await ensureCategory(payload, { tenant: String(tenant.id), title: 'Laptops',  slug: 'laptops',  order: 2, parentSlug: 'products' })
  await ensureCategory(payload, { tenant: String(tenant.id), title: 'iPhone',   slug: 'iphone',   order: 1, parentSlug: 'phones' })  // 3rd level - should be filtered

  console.log('Categories seeded.\n')

  console.log('--- URLs to test in browser ---')
  console.log(`  Home:                http://localhost:3000/${tenant.slug}/zh-TW`)
  console.log(`  Products archive:    http://localhost:3000/${tenant.slug}/zh-TW/categories/products`)
  console.log(`  Phones archive:      http://localhost:3000/${tenant.slug}/zh-TW/categories/phones`)
  console.log(`  iPhone (3rd level):  http://localhost:3000/${tenant.slug}/zh-TW/categories/iphone   (reachable, but not in nav)`)
  console.log(`  Bogus slug (404):    http://localhost:3000/${tenant.slug}/zh-TW/categories/bogus-xyz`)
  console.log(`  English locale:      http://localhost:3000/${tenant.slug}/en/categories/products`)

  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
