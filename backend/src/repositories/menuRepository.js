export function createMenuRepository(database) {
  /** Find the active menu and update marker for a restaurant. */
  async function findActiveWithMarker(code) {
    const { rows } = await database.query(`
      SELECT m.id, m.restaurant_id, m.object_key, m.image_url,
             m.original_file_name, m.content_type, m.file_size,
             m.status, m.version, m.uploaded_at, m.uploaded_by,
             marker.active_version, marker.last_updated_at
      FROM restaurants r
      JOIN menus m ON m.restaurant_id = r.id
      LEFT JOIN menu_update_markers marker ON marker.restaurant_id = r.id
      WHERE r.restaurant_code = $1 AND m.status = 'active'
    `, [code]);
    return rows[0] || null;
  }

  /** Mark or update the latest active menu for a restaurant. */
  async function upsertUpdateMarker(restaurantId, activeMenuId, activeVersion) {
    await database.query(`
      INSERT INTO menu_update_markers (
        restaurant_id, active_menu_id, active_version, last_updated_at
      ) VALUES ($1, $2, $3, NOW())
      ON CONFLICT (restaurant_id) DO UPDATE
      SET active_menu_id = EXCLUDED.active_menu_id,
          active_version = EXCLUDED.active_version,
          last_updated_at = NOW()
    `, [restaurantId, activeMenuId, activeVersion]);
  }

  return { findActiveWithMarker, upsertUpdateMarker };
}
