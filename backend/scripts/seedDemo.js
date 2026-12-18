import 'dotenv/config'
import { closeDatabase, database } from '../src/config/db.js'

try {
  const client = await database.connect()
  try {
    await client.query('BEGIN')
    await client.query(`
      INSERT INTO restaurants (
        restaurant_code, restaurant_name, description,
        address, contact_phone, contact_email,
        subscription_status, status
      ) VALUES (
        'REST001', 'ABC Restaurant', 'Demo restaurant for rehearsal',
        NULL, NULL, NULL, 'active', 'active'
      )
      ON CONFLICT (restaurant_code) DO UPDATE
      SET name = EXCLUDED.restaurant_name,
          restaurant_name = EXCLUDED.restaurant_name,
          description = EXCLUDED.description,
          subscription_status = 'active',
          status = 'active',
          updated_at = NOW()
    `)
    await client.query(`
      SELECT setval(
        'restaurant_code_seq',
        GREATEST(1, COALESCE((SELECT MAX(CAST(SUBSTRING(restaurant_code FROM 5) AS BIGINT)) FROM restaurants), 1)),
        true
      )
    `)
    await client.query('COMMIT')
    console.log('Seeded demo restaurant ABC Restaurant (REST001).')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
} finally {
  await closeDatabase()
}
