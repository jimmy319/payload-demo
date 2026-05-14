import type { CollectionConfig } from 'payload'

import { anyone } from '../access/anyone'
import { authenticated } from '../access/authenticated'
import { slugField } from 'payload'
import { revalidateCategories, revalidateCategoriesOnDelete } from './categoriesHooks/revalidateCategories'

export const Categories: CollectionConfig<'categories'> = {
  slug: 'categories',
  access: {
    create: authenticated,
    delete: authenticated,
    read: anyone,
    update: authenticated,
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'parent', 'order', 'slug'],
  },
  indexes: [
    {
      fields: ['tenant', 'slug'],
      unique: true,
    },
  ],
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      localized: true,
    },
    {
      name: 'order',
      type: 'number',
      admin: {
        description: 'Sort order within siblings (ascending; empty sorts last).',
        position: 'sidebar',
      },
    },
    slugField({
      position: undefined,
      disableUnique: true,
    }),
  ],
  hooks: {
    afterChange: [revalidateCategories],
    afterDelete: [revalidateCategoriesOnDelete],
  },
}
