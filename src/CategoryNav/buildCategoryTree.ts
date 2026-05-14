import type { CategoryTreeNode } from './types'

export type FlatCategory = {
  id: string
  title: string
  slug: string
  parentId: string | null
  order: number | null
}

type HrefBuilder = (slug: string) => string

const compareSiblings = (a: FlatCategory, b: FlatCategory): number => {
  const ao = a.order
  const bo = b.order
  if (ao !== null && bo !== null && ao !== bo) return ao - bo
  if (ao !== null && bo === null) return -1
  if (ao === null && bo !== null) return 1
  return a.title.localeCompare(b.title)
}

export const buildCategoryTree = (
  flat: FlatCategory[],
  hrefFor: HrefBuilder,
): CategoryTreeNode[] => {
  const byId = new Map(flat.map((c) => [c.id, c]))
  const topLevel = flat.filter((c) => c.parentId === null).sort(compareSiblings)

  return topLevel.map((parent) => {
    const children = flat
      .filter((c) => c.parentId === parent.id && byId.has(parent.id))
      .sort(compareSiblings)
      .map((child) => ({
        id: child.id,
        title: child.title,
        slug: child.slug,
        href: hrefFor(child.slug),
        children: [],
      }))

    return {
      id: parent.id,
      title: parent.title,
      slug: parent.slug,
      href: hrefFor(parent.slug),
      children,
    }
  })
}
