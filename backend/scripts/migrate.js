import 'dotenv/config'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { closeDatabase, getPool } from '../src/config/db.js'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const migrationsDirectory = join(scriptDirectory, '../sql/migrations')
const migrationFiles = (await readdir(migrationsDirectory))
  .filter((file) => /^\d+_[\w-]+\.sql$/.test(file))
  .sort()

let client

try {
  client = await getPool().connect()
  await client.query('BEGIN')
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  for (const migrationName of migrationFiles) {
    const alreadyApplied = await client.query(
      'SELECT 1 FROM schema_migrations WHERE migration_name = $1',
      [migrationName],
    )
    if (alreadyApplied.rowCount) continue

    const migrationSql = await readFile(join(migrationsDirectory, migrationName), 'utf8')
    await client.query(migrationSql)
    await client.query(
      'INSERT INTO schema_migrations (migration_name) VALUES ($1)',
      [migrationName],
    )
    console.log(`Applied database migration: ${migrationName}`)
  }

  await client.query('COMMIT')
} catch (error) {
  if (client) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Database migration rollback failed:', rollbackError)
    }
  }
  console.error('Database migration failed.')
  throw error
} finally {
  client?.release()
  await closeDatabase()
}
