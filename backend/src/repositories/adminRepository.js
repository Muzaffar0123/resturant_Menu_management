export function createAdminRepository(database) {
  /** Find an administrator by email. */
  async function findByEmail(email) {
    const { rows } = await database.query(`
      SELECT id, name, email, password_hash, status, created_at, updated_at
      FROM admins
      WHERE lower(email) = lower($1)
    `, [email]);
    return rows[0] || null;
  }

  /** Find an administrator by primary key. */
  async function findById(id) {
    const { rows } = await database.query(`
      SELECT id, name, email, status, created_at, updated_at
      FROM admins
      WHERE id = $1
    `, [id]);
    return rows[0] || null;
  }

  return { findByEmail, findById };
}
