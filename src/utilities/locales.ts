export const supportedLocales = ['zh-TW', 'en'] as const
export type SupportedLocale = (typeof supportedLocales)[number]
export const defaultLocale: SupportedLocale = 'zh-TW'

export const isSupportedLocale = (locale: string): locale is SupportedLocale =>
  (supportedLocales as readonly string[]).includes(locale)
