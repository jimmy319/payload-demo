import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { isSupportedLocale } from '@/utilities/locales'

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  const segments = pathname.split('/').filter(Boolean)

  if (segments.length >= 2) {
    const locale = segments[1]
    if (!isSupportedLocale(locale)) {
      const url = request.nextUrl.clone()
      url.pathname = '/404'
      return NextResponse.rewrite(url)
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!admin|api|next|_next|favicon|.*\\.(?:xml|txt|ico|svg|png|jpg|jpeg|gif|webp|avif)).*)',
  ],
}
