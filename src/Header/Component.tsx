import { HeaderClient } from './Component.client'
import { getCachedTenantGlobal } from '@/utilities/getTenantGlobal'
import React from 'react'

type Props = {
  tenantId: number | string
  locale: string
}

export async function Header({ tenantId, locale }: Props) {
  const headerData = await getCachedTenantGlobal('header', tenantId, locale)()

  return <HeaderClient data={headerData} />
}
