import { describe, it, expect } from 'vitest'
import { buildCategoryTree, type FlatCategory } from '@/CategoryNav/buildCategoryTree'

const hrefFor = (slug: string) => `/acme/zh-TW/categories/${slug}`

describe('buildCategoryTree', () => {
  it('returns empty array when input is empty', () => {
    expect(buildCategoryTree([], hrefFor)).toEqual([])
  })

  it('builds a 2-level tree from a flat list', () => {
    const flat: FlatCategory[] = [
      { id: 'p1', title: 'Parent 1', slug: 'p1', parentId: null, order: 1 },
      { id: 'c1', title: 'Child 1', slug: 'c1', parentId: 'p1', order: 1 },
      { id: 'c2', title: 'Child 2', slug: 'c2', parentId: 'p1', order: 2 },
      { id: 'p2', title: 'Parent 2', slug: 'p2', parentId: null, order: 2 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.id)).toEqual(['p1', 'p2'])
    expect(tree[0].children.map((n) => n.id)).toEqual(['c1', 'c2'])
    expect(tree[1].children).toEqual([])
    expect(tree[0].href).toBe('/acme/zh-TW/categories/p1')
    expect(tree[0].children[0].href).toBe('/acme/zh-TW/categories/c1')
  })

  it('sorts siblings by order ascending; null order sorts last', () => {
    const flat: FlatCategory[] = [
      { id: 'a', title: 'A', slug: 'a', parentId: null, order: null },
      { id: 'b', title: 'B', slug: 'b', parentId: null, order: 1 },
      { id: 'c', title: 'C', slug: 'c', parentId: null, order: 3 },
      { id: 'd', title: 'D', slug: 'd', parentId: null, order: 2 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.id)).toEqual(['b', 'd', 'c', 'a'])
  })

  it('breaks order ties by title ascending', () => {
    const flat: FlatCategory[] = [
      { id: 'x', title: 'Banana', slug: 'x', parentId: null, order: 1 },
      { id: 'y', title: 'Apple', slug: 'y', parentId: null, order: 1 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.title)).toEqual(['Apple', 'Banana'])
  })

  it('filters out categories deeper than 2 levels', () => {
    const flat: FlatCategory[] = [
      { id: 'p', title: 'P', slug: 'p', parentId: null, order: 1 },
      { id: 'c', title: 'C', slug: 'c', parentId: 'p', order: 1 },
      { id: 'g', title: 'G (3rd level)', slug: 'g', parentId: 'c', order: 1 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree[0].children.map((n) => n.id)).toEqual(['c'])
    expect(tree[0].children[0].children).toEqual([])
  })

  it('drops orphans whose parent is missing from input', () => {
    const flat: FlatCategory[] = [
      { id: 'p', title: 'P', slug: 'p', parentId: null, order: 1 },
      { id: 'orphan', title: 'O', slug: 'o', parentId: 'missing', order: 1 },
    ]
    const tree = buildCategoryTree(flat, hrefFor)
    expect(tree.map((n) => n.id)).toEqual(['p'])
  })
})
