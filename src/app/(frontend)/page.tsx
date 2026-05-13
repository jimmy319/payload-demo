import Link from 'next/link'
import React from 'react'

import { getAllTenants } from '@/utilities/getTenantBySlug'
import { defaultLocale, supportedLocales } from '@/utilities/locales'

export default async function PlatformHome() {
  const tenants = await getAllTenants()

  return (
    <main className="container py-16">
      <h1 className="text-3xl font-bold mb-2">Sites</h1>
      <p className="text-muted-foreground mb-8">
        Select a tenant to view its website. (Default locale: {defaultLocale})
      </p>
      {tenants.length === 0 ? (
        <p className="text-muted-foreground">
          No tenants yet. Visit{' '}
          <Link className="underline" href="/admin">
            /admin
          </Link>{' '}
          to create the first one.
        </p>
      ) : (
        <ul className="space-y-3">
          {tenants.map((t) => (
            <li key={t.id}>
              <div className="font-semibold">{t.name}</div>
              <div className="flex gap-3 text-sm">
                {supportedLocales.map((loc) => (
                  <Link key={loc} className="underline" href={`/${t.slug}/${loc}`}>
                    {loc}
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export const dynamic = 'force-dynamic'
