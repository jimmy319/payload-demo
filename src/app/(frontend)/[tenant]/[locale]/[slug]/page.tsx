import type { Metadata } from 'next'

import { PayloadRedirects } from '@/components/PayloadRedirects'
import configPromise from '@payload-config'
import { getPayload, type RequiredDataFromCollectionSlug } from 'payload'
import { draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import React, { cache } from 'react'

import { RenderBlocks } from '@/blocks/RenderBlocks'
import { RenderHero } from '@/heros/RenderHero'
import { generateMeta } from '@/utilities/generateMeta'
import { getTenantBySlug } from '@/utilities/getTenantBySlug'
import { isSupportedLocale, type SupportedLocale } from '@/utilities/locales'
import PageClient from './page.client'
import { LivePreviewListener } from '@/components/LivePreviewListener'

type Args = {
  params: Promise<{
    tenant: string
    locale: string
    slug?: string
  }>
}

export default async function Page({ params: paramsPromise }: Args) {
  const { isEnabled: draft } = await draftMode()
  const { tenant: tenantSlug, locale, slug = 'home' } = await paramsPromise

  if (!isSupportedLocale(locale)) notFound()

  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) notFound()

  const decodedSlug = decodeURIComponent(slug)
  const url = `/${tenantSlug}/${locale}/${decodedSlug}`

  const page = await queryPageBySlug({
    tenantId: tenant.id,
    slug: decodedSlug,
    locale,
  })

  if (!page) {
    return <PayloadRedirects url={url} />
  }

  const { hero, layout } = page

  return (
    <article className="pt-16 pb-24">
      <PageClient />
      <PayloadRedirects disableNotFound url={url} />

      {draft && <LivePreviewListener />}

      <RenderHero {...hero} />
      <RenderBlocks blocks={layout} />
    </article>
  )
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { tenant: tenantSlug, locale, slug = 'home' } = await paramsPromise
  if (!isSupportedLocale(locale)) return {}
  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) return {}
  const decodedSlug = decodeURIComponent(slug)
  const page = await queryPageBySlug({ tenantId: tenant.id, slug: decodedSlug, locale })
  return generateMeta({ doc: page })
}

const queryPageBySlug = cache(
  async ({
    tenantId,
    slug,
    locale,
  }: {
    tenantId: number | string
    slug: string
    locale: SupportedLocale
  }): Promise<RequiredDataFromCollectionSlug<'pages'> | null> => {
    const { isEnabled: draft } = await draftMode()
    const payload = await getPayload({ config: configPromise })

    const result = await payload.find({
      collection: 'pages',
      draft,
      limit: 1,
      pagination: false,
      overrideAccess: draft,
      locale,
      where: {
        and: [{ slug: { equals: slug } }, { tenant: { equals: tenantId } }],
      },
    })

    return result.docs?.[0] ?? null
  },
)
