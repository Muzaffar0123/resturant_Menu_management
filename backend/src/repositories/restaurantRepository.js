export function createRestaurantRepository(database) {
  /** Find a restaurant by its unique public code. */
  async function findByCode(code) {
    const { rows } = await database.query(`
      SELECT id, restaurant_code AS code, name, description,
             contact_phone, contact_email, address,
             subscription_status, status, created_at, updated_at
      FROM restaurants
      WHERE restaurant_code = $1
    `, [code]);
    return rows[0] || null;
  }

  /** Count restaurants for pagination and dashboard totals. */
  async function count() {
    const { rows } = await database.query('SELECT COUNT(*)::int AS total FROM restaurants');
    return rows[0]?.total || 0;
  }

  return { findByCode, count };
}
