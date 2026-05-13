import 'dotenv/config'
import { getPayload } from 'payload'
import configPromise from '../src/payload.config'

const lexicalParagraph = (text: string) => ({
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        version: 1,
        children: [{ type: 'text', version: 1, text, detail: 0, format: 0, mode: 'normal', style: '' }],
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    version: 1,
  },
})

async function main() {
  const payload = await getPayload({ config: await configPromise })

  // 1. Super-admin user
  const existingAdmin = await payload.find({
    collection: 'users',
    where: { email: { equals: 'admin@example.com' } },
    limit: 1,
  })
  let admin = existingAdmin.docs[0]
  if (!admin) {
    admin = await payload.create({
      collection: 'users',
      data: {
        name: 'Super Admin',
        email: 'admin@example.com',
        password: 'password',
        roles: ['super-admin'],
      },
      overrideAccess: true,
    })
    console.log('created super-admin', admin.email)
  } else {
    console.log('super-admin already exists', admin.email)
  }

  // 2. Tenants
  const tenantData = [
    { name: 'Acme Corp', slug: 'acme' },
    { name: 'Globex Industries', slug: 'globex' },
  ]
  const tenants: Record<string, any> = {}
  for (const t of tenantData) {
    const found = await payload.find({
      collection: 'tenants',
      where: { slug: { equals: t.slug } },
      limit: 1,
    })
    tenants[t.slug] =
      found.docs[0] ||
      (await payload.create({
        collection: 'tenants',
        data: t,
        overrideAccess: true,
      }))
    console.log('tenant', t.slug, '->', tenants[t.slug].id)
  }

  // 3. Pages: each tenant has home + about, with zh-TW and en versions
  const pages = [
    {
      slug: 'home',
      zhTW: { title: 'Acme 首頁', body: '歡迎來到 Acme Corp。' },
      en: { title: 'Acme Home', body: 'Welcome to Acme Corp.' },
      tenant: 'acme',
    },
    {
      slug: 'about',
      zhTW: { title: '關於 Acme', body: '我們是一家假設的公司。' },
      en: { title: 'About Acme', body: 'We are a fictional company.' },
      tenant: 'acme',
    },
    {
      slug: 'home',
      zhTW: { title: 'Globex 首頁', body: '歡迎來到 Globex Industries。' },
      en: { title: 'Globex Home', body: 'Welcome to Globex Industries.' },
      tenant: 'globex',
    },
    {
      slug: 'about',
      zhTW: { title: '關於 Globex', body: '另一家虛構公司。' },
      en: { title: 'About Globex', body: 'Another fictional company.' },
      tenant: 'globex',
    },
  ]

  for (const p of pages) {
    const tenantId = tenants[p.tenant].id
    const existing = await payload.find({
      collection: 'pages',
      where: {
        and: [{ slug: { equals: p.slug } }, { tenant: { equals: tenantId } }],
      },
      limit: 1,
      overrideAccess: true,
    })
    let pageId = existing.docs[0]?.id
    if (!pageId) {
      const created = await payload.create({
        collection: 'pages',
        locale: 'zh-TW',
        data: {
          title: p.zhTW.title,
          slug: p.slug,
          _status: 'published',
          tenant: tenantId,
          hero: {
            type: 'lowImpact',
            richText: lexicalParagraph(p.zhTW.body),
          },
          layout: [
            {
              blockType: 'content',
              columns: [
                {
                  size: 'full',
                  richText: lexicalParagraph(p.zhTW.body),
                },
              ],
            },
          ],
        } as any,
        overrideAccess: true,
        context: { disableRevalidate: true },
      })
      pageId = created.id
      console.log('created page', p.tenant, p.slug, '[zh-TW]')
    }

    // English version (update same doc with locale='en')
    await payload.update({
      collection: 'pages',
      id: pageId,
      locale: 'en',
      data: {
        title: p.en.title,
        hero: {
          type: 'lowImpact',
          richText: lexicalParagraph(p.en.body),
        },
        layout: [
          {
            blockType: 'content',
            columns: [
              {
                size: 'full',
                richText: lexicalParagraph(p.en.body),
              },
            ],
          },
        ],
      } as any,
      overrideAccess: true,
      context: { disableRevalidate: true },
    })
    console.log('updated page', p.tenant, p.slug, '[en]')
  }

  // 4. Per-tenant Header / Footer
  for (const slug of ['acme', 'globex']) {
    const tenantId = tenants[slug].id
    for (const collection of ['header', 'footer'] as const) {
      const existing = await payload.find({
        collection,
        where: { tenant: { equals: tenantId } },
        limit: 1,
        overrideAccess: true,
      })
      if (!existing.docs[0]) {
        await payload.create({
          collection,
          locale: 'zh-TW',
          data: {
            tenant: tenantId,
            navItems: [
              {
                link: { type: 'custom', label: '首頁', url: `/${slug}/zh-TW` },
              },
              {
                link: { type: 'custom', label: '關於', url: `/${slug}/zh-TW/about` },
              },
            ],
          } as any,
          overrideAccess: true,
          context: { disableRevalidate: true },
        })
        console.log('created', collection, slug, '[zh-TW]')
      }
    }
  }

  console.log('\nseed complete')
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
