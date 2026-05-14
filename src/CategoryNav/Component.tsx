import React from 'react'

import { getCachedTenantCategoriesTree } from '@/utilities/getTenantCategoriesTree'
import type { SupportedLocale } from '@/utilities/locales'

import { CategoryNavClient } from './Component.client'

type Props = {
  tenantSlug: string
  tenantId: number | string
  locale: SupportedLocale
}

export async function CategoryNav({ tenantSlug, tenantId, locale }: Props) {
  const tree = await getCachedTenantCategoriesTree(tenantSlug, tenantId, locale)()

  if (tree.length === 0) return null

  return <CategoryNavClient tree={tree} />
}
