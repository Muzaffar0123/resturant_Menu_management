import { HttpError } from '../middleware/httpError.js'

const MENU_HISTORY_LIMIT = 3

// Delete inactive menu records beyond the newest three and return their object keys.
async function pruneMenuHistory(client, restaurantId) {
  const { rows } = await client.query(`
    WITH retained_menus AS (
      SELECT id
      FROM menus
      WHERE restaurant_id = $1
      ORDER BY is_active DESC, uploaded_at DESC, id DESC
      LIMIT $2
    ), pruned_menus AS (
      DELETE FROM menus
      WHERE restaurant_id = $1
        AND is_active = FALSE
        AND id NOT IN (SELECT id FROM retained_menus)
      RETURNING object_key
    )
    SELECT object_key FROM pruned_menus
  `, [restaurantId, MENU_HISTORY_LIMIT])
  return rows.map(({ object_key }) => object_key)
}

// Remove pruned objects after the database transaction has committed.
async function deletePrunedObjects(storage, objectKeys) {
  for (const objectKey of objectKeys) {
    try {
      await storage.delete(objectKey)
    } catch {
      continue
    }
  }
}

async function validateExpiry(client, scheduledEndAt) {
  if (!scheduledEndAt || !Number.isFinite(new Date(scheduledEndAt).getTime())) {
    throw new HttpError(400, 'A valid expiry date and time is required.')
  }
  const { rows } = await client.query('SELECT NOW() AS server_now')
  const serverNow = rows[0]?.server_now ? new Date(rows[0].server_now) : new Date()
  if (new Date(scheduledEndAt) <= serverNow) {
    throw new HttpError(400, 'Expiry date and time must be in the future.')
  }
}

export function createMenuService(database, storage) {
  async function synchronizeSchedules() {
    await database.query(`
      UPDATE menus
      SET is_active = FALSE, status = 'inactive'
      WHERE frozen_at IS NOT NULL
         OR (scheduled_end_at IS NOT NULL AND scheduled_end_at <= NOW())
    `)

    await database.query(`
      WITH eligible AS (
        SELECT DISTINCT ON (m.restaurant_id)
          m.id,
          m.restaurant_id
        FROM menus m
        WHERE m.frozen_at IS NULL
          AND (m.scheduled_end_at IS NULL OR m.scheduled_end_at > NOW())
          AND (m.scheduled_start_at IS NULL OR m.scheduled_start_at <= NOW())
          AND m.status = 'inactive'
          AND NOT EXISTS (
            SELECT 1 FROM menus newer
            WHERE newer.restaurant_id = m.restaurant_id
              AND (newer.uploaded_at, newer.id) > (m.uploaded_at, m.id)
          )
        ORDER BY m.restaurant_id, m.scheduled_start_at DESC NULLS LAST, m.uploaded_at DESC, m.id DESC
      )
      UPDATE menus m
      SET is_active = TRUE, status = 'active'
      FROM eligible e
      WHERE m.id = e.id
        AND m.frozen_at IS NULL
        AND (m.scheduled_end_at IS NULL OR m.scheduled_end_at > NOW())
        AND (m.scheduled_start_at IS NULL OR m.scheduled_start_at <= NOW())
        AND NOT EXISTS (
          SELECT 1 FROM menus active_m
          WHERE active_m.restaurant_id = m.restaurant_id
            AND active_m.status = 'active'
            AND active_m.frozen_at IS NULL
            AND (active_m.scheduled_end_at IS NULL OR active_m.scheduled_end_at > NOW())
        )
    `)
  }

  return {
    async listMenus(code) {
      await synchronizeSchedules()
      const { rows } = await database.query(`
        SELECT
          m.id,
          m.restaurant_id,
          m.image_url,
          m.object_key,
          m.original_name,
          m.mime_type,
          m.file_size,
          m.uploaded_at,
          m.is_active,
          m.status,
          m.version,
          m.original_file_name,
          m.content_type,
          m.uploaded_by,
          m.scheduled_start_at,
          m.scheduled_end_at,
          m.frozen_at
        FROM menus m
        JOIN restaurants r ON r.id = m.restaurant_id
        WHERE r.restaurant_code = $1 OR r.id::text = $1
        ORDER BY m.uploaded_at DESC, m.id DESC
      `, [code])
      return rows
    },

    async getActiveMenu(code) {
      await synchronizeSchedules()
      const { rows } = await database.query(`
        SELECT
          r.restaurant_code AS code,
          r.restaurant_name AS name,
          r.description,
          r.status,
          r.subscription_status,
          m.id AS menu_id,
          m.image_url,
          m.object_key,
          m.uploaded_at,
          m.mime_type,
          m.file_size,
          m.version AS menu_version,
          m.scheduled_start_at,
          m.scheduled_end_at,
          m.frozen_at
        FROM restaurants r
        LEFT JOIN menus m
          ON m.restaurant_id = r.id
          AND m.is_active = TRUE
        WHERE r.restaurant_code = $1 OR r.id::text = $1
      `, [code])
      return rows[0] || null
    },

    async firstUploadMenu(code, file, uploadedBy, scheduledEndAt) {
      const uploaded = await storage.upload({
        restaurantCode: code,
        mimeType: file.mimetype,
        buffer: file.buffer,
      })
      let objectKey = uploaded.key
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        const restaurantResult = await client.query(`
          SELECT id, restaurant_code
          FROM restaurants
          WHERE restaurant_code = $1 OR id::text = $1
          FOR UPDATE
        `, [code])
        const restaurant = restaurantResult.rows[0]
        if (!restaurant) {
          await client.query('ROLLBACK')
          await storage.delete(objectKey).catch(() => {})
          return null
        }

        await validateExpiry(client, scheduledEndAt)

        const activeResult = await client.query(`
          SELECT id FROM menus
          WHERE restaurant_id = $1 AND status = 'active'
          LIMIT 1
        `, [restaurant.id])
        if (activeResult.rows[0]) {
          await client.query('ROLLBACK')
          await storage.delete(objectKey).catch(() => {})
          throw new HttpError(409, 'An active menu already exists. Use replacement instead.')
        }

        const menuResult = await client.query(`
          INSERT INTO menus (
            restaurant_id, image_url, object_key, original_name, mime_type,
            file_size, is_active, original_file_name, content_type,
            status, version, uploaded_by,
            scheduled_start_at, scheduled_end_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            CASE WHEN $8::TIMESTAMPTZ > NOW() THEN TRUE ELSE FALSE END,
            $4, $5,
            CASE WHEN $8::TIMESTAMPTZ > NOW() THEN 'active' ELSE 'inactive' END,
            1, $7, NOW(), $8
          )
          RETURNING id, object_key, uploaded_at, is_active, status, version
        `, [restaurant.id, uploaded.url, objectKey, file.originalname, file.mimetype, file.size, uploadedBy || null, scheduledEndAt])

        const menu = menuResult.rows[0]
        await client.query(`UPDATE restaurants SET last_menu_update = $1, updated_at = NOW() WHERE id = $2`, [menu.uploaded_at, restaurant.id])
        await client.query(`
          INSERT INTO menu_update_markers (restaurant_id, active_menu_id, active_version, last_updated_at)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (restaurant_id) DO UPDATE
          SET active_menu_id = EXCLUDED.active_menu_id,
              active_version = EXCLUDED.active_version,
              last_updated_at = EXCLUDED.last_updated_at
        `, [restaurant.id, menu.is_active ? menu.id : null, menu.is_active ? 1 : 0, menu.uploaded_at])
        const prunedObjectKeys = await pruneMenuHistory(client, restaurant.id)
        await client.query('COMMIT')
        await deletePrunedObjects(storage, prunedObjectKeys)
        return menu
      } catch (error) {
        await client.query('ROLLBACK')
        await storage.delete(objectKey).catch(() => {})
        throw error
      } finally {
        client.release()
      }
    },

    async replaceMenu(code, file, uploadedBy, scheduledEndAt) {
      let objectKey
      const uploaded = await storage.upload({
        restaurantCode: code,
        mimeType: file.mimetype,
        buffer: file.buffer,
      })
      objectKey = uploaded.key

      const client = await database.connect()
      try {
        await client.query('BEGIN')
        const restaurantResult = await client.query(`
          SELECT id, restaurant_code
          FROM restaurants
          WHERE restaurant_code = $1 OR id::text = $1
          FOR UPDATE
        `, [code])
        const restaurant = restaurantResult.rows[0]
        if (!restaurant) {
          await client.query('ROLLBACK')
          await storage.delete(objectKey).catch(() => {})
          return null
        }

        await validateExpiry(client, scheduledEndAt)

        await client.query(`
          UPDATE menus
          SET is_active = FALSE,
              status = 'inactive',
              scheduled_end_at = NOW()
          WHERE restaurant_id = $1
        `, [restaurant.id])

        const versionResult = await client.query(`
          SELECT COALESCE(MAX(version), 0)::bigint AS version
          FROM menus
          WHERE restaurant_id = $1
        `, [restaurant.id])
        const nextVersion = Number(versionResult.rows[0]?.version || 0) + 1

        const menuResult = await client.query(`
          INSERT INTO menus (
            restaurant_id,
            image_url,
            object_key,
            original_name,
            mime_type,
            file_size,
            is_active,
            original_file_name,
            content_type,
            status,
            version,
            uploaded_by,
            scheduled_start_at,
            scheduled_end_at
          )
          VALUES (
            $1, $2, $3, $4, $5, $6,
            CASE WHEN $9::TIMESTAMPTZ > NOW() THEN TRUE ELSE FALSE END,
            $4, $5,
            CASE WHEN $9::TIMESTAMPTZ > NOW() THEN 'active' ELSE 'inactive' END,
            $7, $8, NOW(), $9
          )
          RETURNING id, object_key, uploaded_at, is_active, status, version
        `, [
          restaurant.id,
          uploaded.url,
          objectKey,
          file.originalname,
          file.mimetype,
          file.size,
          nextVersion,
          uploadedBy || null,
          scheduledEndAt,
        ])

        const menu = menuResult.rows[0]
        await client.query(`
          UPDATE restaurants
          SET last_menu_update = $1,
              updated_at = NOW()
          WHERE id = $2
        `, [menu.uploaded_at, restaurant.id])
        await client.query(`
          INSERT INTO menu_update_markers (
            restaurant_id, active_menu_id, active_version, last_updated_at
          ) VALUES ($1, $2, $3, $4)
          ON CONFLICT (restaurant_id) DO UPDATE
          SET active_menu_id = EXCLUDED.active_menu_id,
              active_version = EXCLUDED.active_version,
              last_updated_at = EXCLUDED.last_updated_at
        `, [restaurant.id, menu.is_active ? menu.id : null, menu.is_active ? menu.version : 0, menu.uploaded_at])
        const prunedObjectKeys = await pruneMenuHistory(client, restaurant.id)
        await client.query('COMMIT')
        await deletePrunedObjects(storage, prunedObjectKeys)
        return menu
      } catch (error) {
        await client.query('ROLLBACK')
        if (objectKey) await storage.delete(objectKey).catch(() => {})
        throw error
      } finally {
        client.release()
      }
    },

    async getMenuVersion(code) {
      const { rows } = await database.query(`
        SELECT marker.active_menu_id, marker.active_version,
               marker.last_updated_at
        FROM restaurants r
        LEFT JOIN menu_update_markers marker ON marker.restaurant_id = r.id
        WHERE r.restaurant_code = $1 OR r.id::text = $1
      `, [code])
      return rows[0] || null
    },

    async setActiveMenu(code, menuId) {
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        const selected = await client.query(`
          SELECT m.id, m.uploaded_at, m.frozen_at, m.scheduled_start_at, m.scheduled_end_at,
                 NOT EXISTS (
                   SELECT 1 FROM menus newer
                   WHERE newer.restaurant_id = m.restaurant_id
                     AND (newer.uploaded_at, newer.id) > (m.uploaded_at, m.id)
                 ) AS is_latest
          FROM menus m
          JOIN restaurants r ON r.id = m.restaurant_id
          WHERE (r.restaurant_code = $1 OR r.id::text = $1)
            AND m.id = $2
          FOR UPDATE
        `, [code, menuId])
        const menu = selected.rows[0]
        if (!menu) {
          await client.query('ROLLBACK')
          return null
        }
        if (!menu.is_latest) {
          await client.query('ROLLBACK')
          throw new HttpError(409, 'Replaced menus cannot be activated.')
        }
        if (menu.frozen_at) {
          await client.query('ROLLBACK')
          throw new HttpError(409, 'Frozen menus must be unfrozen before activation.')
        }
        if (menu.scheduled_end_at && new Date(menu.scheduled_end_at) <= new Date()) {
          await client.query('ROLLBACK')
          throw new HttpError(409, 'Expired menus must be rescheduled before activation.')
        }
        if (menu.scheduled_start_at && new Date(menu.scheduled_start_at) > new Date()) {
          await client.query('ROLLBACK')
          throw new HttpError(409, 'Scheduled menus cannot be activated before their start time.')
        }
        await client.query(`
          UPDATE menus m
          SET is_active = FALSE
          FROM restaurants r
          WHERE m.restaurant_id = r.id
            AND (r.restaurant_code = $1 OR r.id::text = $1)
            AND m.id <> $2
        `, [code, menuId])
        await client.query(`
          UPDATE menus m
          SET is_active = TRUE
          FROM restaurants r
          WHERE m.restaurant_id = r.id
            AND (r.restaurant_code = $1 OR r.id::text = $1)
            AND m.id = $2
        `, [code, menuId])
        await client.query(`
          UPDATE restaurants
          SET last_menu_update = $1,
              updated_at = NOW()
          WHERE restaurant_code = $2
        `, [menu.uploaded_at, code])
        await client.query('COMMIT')
        return menu
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },

    async updateMenuSchedule(code, menuId, scheduledEndAt) {
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        const selected = await client.query(`
          SELECT m.id, m.frozen_at, m.uploaded_at
          FROM menus m
          JOIN restaurants r ON r.id = m.restaurant_id
          WHERE (r.restaurant_code = $1 OR r.id::text = $1) AND m.id = $2
          FOR UPDATE
        `, [code, menuId])
        const menu = selected.rows[0]
        if (!menu) {
          await client.query('ROLLBACK')
          return null
        }

        await validateExpiry(client, scheduledEndAt)

        await client.query(`
          UPDATE menus m
          SET scheduled_start_at = m.uploaded_at,
              scheduled_end_at = $3,
              is_active = CASE
                WHEN m.frozen_at IS NULL
                  AND $3 > NOW()
                  AND NOT EXISTS (
                    SELECT 1 FROM menus newer
                    WHERE newer.restaurant_id = m.restaurant_id
                      AND (newer.uploaded_at, newer.id) > (m.uploaded_at, m.id)
                  )
                THEN TRUE ELSE FALSE END,
              status = CASE
                WHEN m.frozen_at IS NULL
                  AND $3 > NOW()
                  AND NOT EXISTS (
                    SELECT 1 FROM menus newer
                    WHERE newer.restaurant_id = m.restaurant_id
                      AND (newer.uploaded_at, newer.id) > (m.uploaded_at, m.id)
                  )
                THEN 'active' ELSE 'inactive' END
          FROM restaurants r
          WHERE m.restaurant_id = r.id
            AND (r.restaurant_code = $1 OR r.id::text = $1)
            AND m.id = $2
        `, [code, menuId, scheduledEndAt])

        await client.query(`
          UPDATE menus m
          SET is_active = FALSE, status = 'inactive'
          FROM restaurants r
          WHERE m.restaurant_id = r.id
            AND (r.restaurant_code = $1 OR r.id::text = $1)
            AND m.id <> $2
            AND m.status = 'active'
            AND EXISTS (
              SELECT 1 FROM menus selected
              WHERE selected.id = $2
                AND NOT EXISTS (
                  SELECT 1 FROM menus newer
                  WHERE newer.restaurant_id = selected.restaurant_id
                    AND (newer.uploaded_at, newer.id) > (selected.uploaded_at, selected.id)
                )
            )
        `, [code, menuId])

        await client.query('COMMIT')
        await synchronizeSchedules()
        return menu
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },

    async setMenuFrozen(code, menuId, frozen) {
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        const selected = await client.query(`
          SELECT m.id
          FROM menus m
          JOIN restaurants r ON r.id = m.restaurant_id
          WHERE (r.restaurant_code = $1 OR r.id::text = $1) AND m.id = $2
          FOR UPDATE
        `, [code, menuId])
        if (!selected.rows[0]) {
          await client.query('ROLLBACK')
          return null
        }

        await client.query(`
          UPDATE menus m
          SET frozen_at = CASE WHEN $3 THEN NOW() ELSE NULL END,
              is_active = CASE
                WHEN $3 THEN FALSE
                WHEN m.frozen_at IS NOT NULL
                  AND (m.scheduled_end_at IS NULL OR m.scheduled_end_at > NOW())
                  AND (m.scheduled_start_at IS NULL OR m.scheduled_start_at <= NOW())
                  AND NOT EXISTS (
                    SELECT 1 FROM menus newer
                    WHERE newer.restaurant_id = m.restaurant_id
                      AND (newer.uploaded_at, newer.id) > (m.uploaded_at, m.id)
                  )
                THEN TRUE ELSE FALSE END,
              status = CASE
                WHEN $3 THEN 'inactive'
                WHEN m.frozen_at IS NOT NULL
                  AND (m.scheduled_end_at IS NULL OR m.scheduled_end_at > NOW())
                  AND (m.scheduled_start_at IS NULL OR m.scheduled_start_at <= NOW())
                  AND NOT EXISTS (
                    SELECT 1 FROM menus newer
                    WHERE newer.restaurant_id = m.restaurant_id
                      AND (newer.uploaded_at, newer.id) > (m.uploaded_at, m.id)
                  )
                THEN 'active' ELSE 'inactive' END
          FROM restaurants r
          WHERE m.restaurant_id = r.id
            AND (r.restaurant_code = $1 OR r.id::text = $1)
            AND m.id = $2
        `, [code, menuId, frozen])

        if (!frozen) await synchronizeSchedules()
        await client.query('COMMIT')
        const updated = await this.listMenus(code)
        return updated.find((menu) => Number(menu.id) === menuId) || null
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },

    async deleteMenu(code, menuId) {
      const client = await database.connect()
      try {
        await client.query('BEGIN')
        const selected = await client.query(`
          SELECT m.id, m.object_key, m.is_active
          FROM menus m
          JOIN restaurants r ON r.id = m.restaurant_id
          WHERE (r.restaurant_code = $1 OR r.id::text = $1) AND m.id = $2
          FOR UPDATE
        `, [code, menuId])
        const menu = selected.rows[0]
        if (!menu) {
          await client.query('ROLLBACK')
          return null
        }

        await client.query(`
          DELETE FROM menus m
          USING restaurants r
          WHERE m.restaurant_id = r.id
            AND (r.restaurant_code = $1 OR r.id::text = $1)
            AND m.id = $2
        `, [code, menuId])
        if (menu.is_active) {
          await client.query(`
            UPDATE menu_update_markers marker
            SET active_menu_id = NULL, active_version = 0
            FROM restaurants r
            WHERE marker.restaurant_id = r.id
              AND (r.restaurant_code = $1 OR r.id::text = $1)
          `, [code])
        }
        await client.query('COMMIT')
        await synchronizeSchedules()
        return menu
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
  }
}
