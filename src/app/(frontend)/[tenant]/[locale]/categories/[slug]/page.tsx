import type { Metadata } from 'next'
import Link from 'next/link'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { notFound } from 'next/navigation'
import React, { cache } from 'react'

import { CollectionArchive } from '@/components/CollectionArchive'
import { PageRange } from '@/components/PageRange'
import { getTenantBySlug } from '@/utilities/getTenantBySlug'
import { isSupportedLocale, type SupportedLocale } from '@/utilities/locales'

export const revalidate = 600

const POSTS_PER_PAGE = 12

type Args = {
  params: Promise<{ tenant: string; locale: string; slug: string }>
  searchParams: Promise<{ page?: string }>
}

const queryCategoryBySlug = cache(
  async (tenantId: number | string, slug: string, locale: SupportedLocale) => {
    const payload = await getPayload({ config: configPromise })
    const result = await payload.find({
      collection: 'categories',
      where: {
        and: [{ tenant: { equals: tenantId } }, { slug: { equals: slug } }],
      },
      limit: 1,
      depth: 1,
      locale,
      pagination: false,
      overrideAccess: true,
    })
    return result.docs[0] ?? null
  },
)

export default async function CategoryArchivePage({ params, searchParams }: Args) {
  const { tenant: tenantSlug, locale, slug } = await params
  const { page: pageParam } = await searchParams

  if (!isSupportedLocale(locale)) notFound()
  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) notFound()

  const decodedSlug = decodeURIComponent(slug)
  const category = await queryCategoryBySlug(tenant.id, decodedSlug, locale)
  if (!category) notFound()

  const pageNumber = Math.max(1, Number(pageParam) || 1)

  const payload = await getPayload({ config: configPromise })
  const posts = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: POSTS_PER_PAGE,
    page: pageNumber,
    locale,
    overrideAccess: false,
    where: {
      and: [
        { tenant: { equals: tenant.id } },
        { categories: { in: [category.id] } },
      ],
    },
  })

  const basePath = `/${tenantSlug}/${locale}/categories/${decodedSlug}`
  const breadcrumbs = (category.breadcrumbs ?? []).filter(
    (b) => b.label && b.doc && (typeof b.doc === 'string' ? b.doc : b.doc.id) !== category.id,
  )

  return (
    <div className="pt-12 pb-16">
      <div className="container mb-6">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground mb-2">
            {breadcrumbs.map((b, i) => {
              const docId = typeof b.doc === 'string' ? b.doc : b.doc?.id
              return (
                <span key={b.id ?? docId ?? i}>
                  {b.label}
                  {i < breadcrumbs.length - 1 && <span className="mx-1">/</span>}
                </span>
              )
            })}
          </nav>
        )}
        <h1 className="text-3xl font-semibold">{category.title}</h1>
      </div>

      {posts.totalDocs > 0 ? (
        <>
          <div className="container mb-8">
            <PageRange
              collection="posts"
              currentPage={posts.page ?? 1}
              limit={POSTS_PER_PAGE}
              totalDocs={posts.totalDocs}
            />
          </div>

          <CollectionArchive posts={posts.docs} />

          {posts.totalPages > 1 && (
            <div className="container mt-8 flex justify-between text-sm">
              {pageNumber > 1 ? (
                <Link
                  href={`${basePath}${pageNumber - 1 === 1 ? '' : `?page=${pageNumber - 1}`}`}
                  className="hover:text-primary"
                >
                  ← Prev
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">
                Page {posts.page} of {posts.totalPages}
              </span>
              {pageNumber < posts.totalPages ? (
                <Link href={`${basePath}?page=${pageNumber + 1}`} className="hover:text-primary">
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </div>
          )}
        </>
      ) : (
        <div className="container py-12 text-center text-muted-foreground">
          {locale === 'zh-TW' ? '此分類目前沒有文章' : 'No posts in this category yet'}
        </div>
      )}
    </div>
  )
}

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { tenant: tenantSlug, locale, slug } = await params
  if (!isSupportedLocale(locale)) return {}
  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) return {}
  const category = await queryCategoryBySlug(tenant.id, decodeURIComponent(slug), locale)
  if (!category) return {}
  return { title: `${category.title} | ${tenant.name}` }
}
