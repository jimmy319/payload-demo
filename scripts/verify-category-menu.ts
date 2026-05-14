import 'dotenv/config'
import { getPayload } from 'payload'
import configPromise from '../src/payload.config'

type Titles = { 'zh-TW': string; en: string }

async function ensureCategory(payload: any, data: {
  tenant: string
  titles: Titles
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

  let docId: string
  if (existing.docs[0]) {
    docId = existing.docs[0].id
  } else {
    // Create in zh-TW (default) with Chinese title
    const created = await payload.create({
      collection: 'categories',
      data: {
        tenant: data.tenant,
        title: data.titles['zh-TW'],
        slug: data.slug,
        generateSlug: false,
        ...(data.order !== undefined ? { order: data.order } : {}),
        ...(parentId ? { parent: parentId } : {}),
      },
      locale: 'zh-TW',
      overrideAccess: true,
    })
    docId = created.id
  }

  // Always upsert zh-TW + en titles so re-runs converge on the right localized values
  await payload.update({
    collection: 'categories',
    id: docId,
    data: { title: data.titles['zh-TW'] },
    locale: 'zh-TW',
    overrideAccess: true,
  })
  await payload.update({
    collection: 'categories',
    id: docId,
    data: { title: data.titles.en },
    locale: 'en',
    overrideAccess: true,
  })

  return docId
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

  // Build test fixture: 3 top-level (order 3,1,2) + 2 children + 1 grandchild
  const tenantId = String(tenant.id)
  await ensureCategory(payload, { tenant: tenantId, slug: 'products', order: 1, titles: { 'zh-TW': '產品',     en: 'Products' } })
  await ensureCategory(payload, { tenant: tenantId, slug: 'about',    order: 2, titles: { 'zh-TW': '關於我們', en: 'About' } })
  await ensureCategory(payload, { tenant: tenantId, slug: 'news',     order: 3, titles: { 'zh-TW': '最新消息', en: 'News' } })
  await ensureCategory(payload, { tenant: tenantId, slug: 'phones',   order: 1, parentSlug: 'products', titles: { 'zh-TW': '手機',     en: 'Phones' } })
  await ensureCategory(payload, { tenant: tenantId, slug: 'laptops',  order: 2, parentSlug: 'products', titles: { 'zh-TW': '筆電',     en: 'Laptops' } })
  await ensureCategory(payload, { tenant: tenantId, slug: 'iphone',   order: 1, parentSlug: 'phones',   titles: { 'zh-TW': 'iPhone',   en: 'iPhone' } })  // 3rd level

  console.log('Categories seeded with bilingual titles.\n')

  console.log('--- URLs to test in browser ---')
  console.log(`  Home (zh-TW):        http://localhost:3000/${tenant.slug}/zh-TW`)
  console.log(`  Home (en):           http://localhost:3000/${tenant.slug}/en`)
  console.log(`  產品 archive:        http://localhost:3000/${tenant.slug}/zh-TW/categories/products`)
  console.log(`  手機 archive:        http://localhost:3000/${tenant.slug}/zh-TW/categories/phones`)
  console.log(`  iPhone (3rd level):  http://localhost:3000/${tenant.slug}/zh-TW/categories/iphone   (reachable, not in nav)`)
  console.log(`  Bogus slug (404):    http://localhost:3000/${tenant.slug}/zh-TW/categories/bogus-xyz`)
  console.log(`  English locale:      http://localhost:3000/${tenant.slug}/en/categories/products`)

  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
