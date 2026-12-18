import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { closeDatabase, database } from '../src/config/db.js'

const email = process.env.ADMIN_EMAIL?.trim()
const password = process.env.ADMIN_PASSWORD
const displayName = process.env.ADMIN_NAME?.trim() || 'System Administrator'
const phone = process.env.ADMIN_PHONE?.trim() || null
const passwordBytes = password ? Buffer.byteLength(password) : 0

if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  || passwordBytes < 12 || passwordBytes > 72) {
  throw new Error('Set a valid ADMIN_EMAIL and an ADMIN_PASSWORD of 12 to 72 UTF-8 bytes.')
}

try {
  const passwordHash = await bcrypt.hash(password, 12)
  await database.query(
    `INSERT INTO admins (
       email, password_hash, name, display_name, phone, status, is_active
     ) VALUES ($1, $2, $3, $3, $4, 'active', TRUE)`,
    [email.toLowerCase(), passwordHash, displayName, phone],
  )
  console.log(`Created administrator account for ${email}.`)
} catch (error) {
  if (error.code === '23505') {
    throw new Error('An administrator with that email already exists.')
  }
  throw error
} finally {
  await closeDatabase()
}
