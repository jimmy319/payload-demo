import type { Metadata } from 'next'

import { RelatedPosts } from '@/blocks/RelatedPosts/Component'
import { PayloadRedirects } from '@/components/PayloadRedirects'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { draftMode } from 'next/headers'
import { notFound } from 'next/navigation'
import React, { cache } from 'react'
import RichText from '@/components/RichText'

import { PostHero } from '@/heros/PostHero'
import { generateMeta } from '@/utilities/generateMeta'
import { getTenantBySlug } from '@/utilities/getTenantBySlug'
import { isSupportedLocale, type SupportedLocale } from '@/utilities/locales'
import PageClient from './page.client'
import { LivePreviewListener } from '@/components/LivePreviewListener'

type Args = {
  params: Promise<{
    tenant: string
    locale: string
    slug: string
  }>
}

export default async function PostPage({ params: paramsPromise }: Args) {
  const { isEnabled: draft } = await draftMode()
  const { tenant: tenantSlug, locale, slug } = await paramsPromise

  if (!isSupportedLocale(locale)) notFound()
  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) notFound()

  const decodedSlug = decodeURIComponent(slug)
  const url = `/${tenantSlug}/${locale}/posts/${decodedSlug}`
  const post = await queryPostBySlug({ tenantId: tenant.id, slug: decodedSlug, locale })

  if (!post) return <PayloadRedirects url={url} />

  return (
    <article className="pt-16 pb-16">
      <PageClient />
      <PayloadRedirects disableNotFound url={url} />

      {draft && <LivePreviewListener />}

      <PostHero post={post} />

      <div className="flex flex-col items-center gap-4 pt-8">
        <div className="container">
          <RichText className="max-w-[48rem] mx-auto" data={post.content} enableGutter={false} />
          {post.relatedPosts && post.relatedPosts.length > 0 && (
            <RelatedPosts
              className="mt-12 max-w-[52rem] lg:grid lg:grid-cols-subgrid col-start-1 col-span-3 grid-rows-[2fr]"
              docs={post.relatedPosts.filter((post) => typeof post === 'object')}
            />
          )}
        </div>
      </div>
    </article>
  )
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { tenant: tenantSlug, locale, slug } = await paramsPromise
  if (!isSupportedLocale(locale)) return {}
  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) return {}
  const decodedSlug = decodeURIComponent(slug)
  const post = await queryPostBySlug({ tenantId: tenant.id, slug: decodedSlug, locale })
  return generateMeta({ doc: post })
}

const queryPostBySlug = cache(
  async ({
    tenantId,
    slug,
    locale,
  }: {
    tenantId: number | string
    slug: string
    locale: SupportedLocale
  }) => {
    const { isEnabled: draft } = await draftMode()
    const payload = await getPayload({ config: configPromise })

    const result = await payload.find({
      collection: 'posts',
      draft,
      limit: 1,
      overrideAccess: draft,
      pagination: false,
      locale,
      where: {
        and: [{ slug: { equals: slug } }, { tenant: { equals: tenantId } }],
      },
    })

    return result.docs?.[0] || null
  },
)
