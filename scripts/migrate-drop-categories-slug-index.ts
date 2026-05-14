import 'dotenv/config'
import { getPayload } from 'payload'
import configPromise from '../src/payload.config'

async function main() {
  const payload = await getPayload({ config: await configPromise })

  // payload.db.collections is typed via @payloadcms/db-mongodb's module augmentation
  // (DatabaseAdapter interface) as { [slug: string]: CollectionModel }, where
  // CollectionModel extends Mongoose Model<any>. Mongoose Model exposes .collection
  // (a MongoDB Collection) which has indexExists() and dropIndex().
  const model = (payload.db as { collections: Record<string, { collection: { indexExists: (name: string) => Promise<boolean>; dropIndex: (name: string) => Promise<void> } }> }).collections['categories']

  if (!model) {
    console.error(
      'Categories Mongoose model not accessible via payload.db.collections["categories"] — verify the accessor for this Payload version.',
    )
    process.exit(1)
  }

  const exists = await model.collection.indexExists('slug_1')
  if (exists) {
    await model.collection.dropIndex('slug_1')
    console.log('Dropped stale slug_1 index')
  } else {
    console.log('No stale slug_1 index found — nothing to do')
  }

  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
