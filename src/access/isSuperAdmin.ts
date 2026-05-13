import type { User } from '@/payload-types'

type AnyAccessArgs = {
  req: { user?: (User & { roles?: ('super-admin' | 'user')[] | null }) | null }
}

export const isSuperAdmin = ({ req: { user } }: AnyAccessArgs): boolean => {
  return Boolean(user?.roles?.includes('super-admin'))
}
