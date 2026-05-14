import { notFound } from 'next/navigation'
import React from 'react'

import { CategoryNav } from '@/CategoryNav/Component'
import { Footer } from '@/Footer/Component'
import { Header } from '@/Header/Component'
import { getTenantBySlug } from '@/utilities/getTenantBySlug'
import { isSupportedLocale } from '@/utilities/locales'

type Args = {
  children: React.ReactNode
  params: Promise<{
    tenant: string
    locale: string
  }>
}

export default async function TenantLocaleLayout({ children, params: paramsPromise }: Args) {
  const { tenant: tenantSlug, locale } = await paramsPromise

  if (!isSupportedLocale(locale)) {
    notFound()
  }

  const tenant = await getTenantBySlug(tenantSlug)
  if (!tenant) {
    notFound()
  }

  return (
    <>
      <Header tenantId={tenant.id} locale={locale} />
      <CategoryNav tenantSlug={tenantSlug} tenantId={tenant.id} locale={locale} />
      {children}
      <Footer tenantId={tenant.id} locale={locale} />
    </>
  )
}
