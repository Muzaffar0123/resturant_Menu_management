const restaurantColumns = `
  id,
  restaurant_code AS code,
  restaurant_code,
  restaurant_name AS name,
  restaurant_name,
  description,
  status,
  contact_phone,
  contact_email,
  address,
  subscription_status,
  subscription_started_at,
  subscription_expires_at,
  last_menu_update,
  created_at,
  updated_at
`

export function createRestaurantService(database) {
  return {
    async listRestaurants({ search, subscription, sort = 'created_desc', limit, offset } = {}) {
      const values = []
      const conditions = []

      if (search) {
        values.push(`%${search}%`)
        conditions.push(`(r.restaurant_name ILIKE $${values.length} OR r.restaurant_code ILIKE $${values.length})`)
      }
      if (subscription === 'active' || subscription === 'inactive') {
        values.push(subscription)
        conditions.push(`r.subscription_status = $${values.length}`)
      }

      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
      const sortClause = {
        name_asc: 'r.restaurant_name ASC, r.id ASC',
        name_desc: 'r.restaurant_name DESC, r.id DESC',
        code_asc: 'r.restaurant_code ASC',
        code_desc: 'r.restaurant_code DESC',
        created_asc: 'r.created_at ASC, r.id ASC',
        created_desc: 'r.created_at DESC, r.id DESC',
      }[sort] || 'r.created_at DESC, r.id DESC'

      let pagination = ''
      if (limit) {
        values.push(limit)
        const limitIndex = values.length
        values.push(offset || 0)
        pagination = `LIMIT $${limitIndex} OFFSET $${values.length}`
      }

      const { rows } = await database.query(`
        SELECT
          r.id,
          r.restaurant_code AS code,
          r.restaurant_code,
          r.restaurant_name AS name,
          r.restaurant_name,
          r.description,
          r.status,
          r.contact_phone,
          r.contact_email,
          r.address,
          r.subscription_status,
          r.subscription_started_at,
          r.subscription_expires_at,
          r.last_menu_update,
          r.created_at,
          r.updated_at,
          m.id AS menu_id,
          m.image_url,
          m.object_key,
          m.uploaded_at
        FROM restaurants r
        LEFT JOIN menus m
          ON m.restaurant_id = r.id
          AND m.is_active = TRUE
        ${where}
        ORDER BY ${sortClause}
        ${pagination}
      `, values)
      return rows
    },

    async getRestaurant(code) {
      const { rows } = await database.query(`
        SELECT
          r.id,
          r.restaurant_code AS code,
          r.restaurant_code,
          r.restaurant_name AS name,
          r.restaurant_name,
          r.description,
          r.subscription_status,
          r.created_at,
          r.updated_at,
          m.id AS menu_id,
          m.image_url,
          m.object_key,
          m.uploaded_at
        FROM restaurants r
        LEFT JOIN menus m
          ON m.restaurant_id = r.id
          AND m.is_active = TRUE
        WHERE r.restaurant_code = $1 OR r.id::text = $1
      `, [code])
      return rows[0] || null
    },

    async createRestaurant({ name, description, address, contactPhone, contactEmail, subscriptionStatus }) {
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        const { rows } = await client.query(`
        WITH next_code AS MATERIALIZED (
          SELECT nextval('restaurant_code_seq') AS value
        )
        INSERT INTO restaurants (
          restaurant_code,
          restaurant_name,
          description,
          address,
          contact_phone,
          contact_email,
          subscription_status
        )
        SELECT
          'REST' || LPAD(value::text, GREATEST(3, length(value::text)), '0'),
          $1,
          $2,
          $3,
          $4,
          $5,
          $6
        FROM next_code
        RETURNING ${restaurantColumns}
      `, [name, description, address ?? null, contactPhone ?? null, contactEmail ?? null, subscriptionStatus])
        await client.query('COMMIT')
        return rows[0]
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },

    async updateRestaurant(code, fields) {
      const columns = {
        name: 'restaurant_name',
        description: 'description',
        status: 'status',
        contactPhone: 'contact_phone',
        contactEmail: 'contact_email',
        address: 'address',
        subscriptionStatus: 'subscription_status',
        subscriptionStartedAt: 'subscription_started_at',
        subscriptionExpiresAt: 'subscription_expires_at',
      }
      const values = []
      const assignments = []

      for (const [field, value] of Object.entries(fields)) {
        values.push(value)
        assignments.push(`${columns[field]} = $${values.length}`)
      }

      values.push(code)
      const { rows } = await database.query(`
        UPDATE restaurants
        SET ${assignments.join(', ')}, updated_at = NOW()
        WHERE restaurant_code = $${values.length} OR id::text = $${values.length}
        RETURNING ${restaurantColumns}
      `, values)
      return rows[0] || null
    },

    async logActivity({ adminId, restaurantId, action, details }) {
      await database.query(`
        INSERT INTO activity_logs (admin_id, restaurant_id, action, details)
        VALUES ($1, $2, $3, $4::jsonb)
      `, [adminId || null, restaurantId || null, action, JSON.stringify(details || {})])
    },

    // Clear all stored administrator activity log entries.
    async clearRecentActivity() {
      await database.query('DELETE FROM activity_logs')
    },

    async getRecentActivity() {
      const { rows } = await database.query(`
        SELECT
          al.id,
          al.action,
          al.details,
          al.created_at,
          r.restaurant_code AS code,
          r.restaurant_name AS name,
          a.email AS admin_email
        FROM activity_logs al
        LEFT JOIN restaurants r ON r.id = al.restaurant_id
        LEFT JOIN admins a ON a.id = al.admin_id
        ORDER BY al.created_at DESC
        LIMIT 20
      `)
      return rows
    },

    async deleteRestaurant(code) {
      const { rows } = await database.query(
        'DELETE FROM restaurants WHERE restaurant_code = $1 OR id::text = $1 RETURNING restaurant_code AS code',
        [code],
      )
      return rows[0] || null
    },

    async getStats() {
      const { rows } = await database.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'active')::int AS "activeRestaurants",
          COUNT(*) FILTER (WHERE status = 'inactive')::int AS "inactiveRestaurants",
          COUNT(*) FILTER (WHERE subscription_status = 'active')::int AS active,
          COUNT(*) FILTER (WHERE subscription_status = 'inactive')::int AS inactive,
          (
            SELECT COUNT(*)::int FROM menus
          ) AS "totalMenus",
          (
            SELECT COUNT(DISTINCT restaurant_id)::int
            FROM menus
            WHERE is_active = TRUE
          ) AS "withActiveMenus",
          (
            SELECT COUNT(DISTINCT restaurant_id)::int
            FROM menus
          ) AS "withMenus",
          COALESCE(
            (
              SELECT json_agg(recent_update ORDER BY recent_update.uploaded_at DESC)
              FROM (
                SELECT
                  r.restaurant_code AS code,
                  r.restaurant_name AS name,
                  m.uploaded_at
                FROM menus m
                JOIN restaurants r ON r.id = m.restaurant_id
                ORDER BY m.uploaded_at DESC
                LIMIT 5
              ) recent_update
            ),
            '[]'::json
          ) AS "recentMenuUpdates"
        FROM restaurants
      `)
      return rows[0]
    },
  }
}
