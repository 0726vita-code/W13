const { getSql, ensureTables, getUserFromRequest } = require('./_db');

module.exports = async function handler(req, res) {
  try {
    const sql = getSql();
    await ensureTables(sql);

    const user = await getUserFromRequest(req, sql);
    if (!user) {
      return res.status(401).json({ error: '請先登入會員' });
    }

    if (req.method === 'GET') {
      const pets = await sql`
        SELECT id, name, species, size, notes, created_at
        FROM pets
        WHERE user_id = ${user.id}
        ORDER BY id DESC
      `;
      return res.status(200).json({ pets });
    }

    if (req.method === 'POST') {
      const { name, species, size, notes } = req.body || {};
      const cleanName = (name || '').trim();
      const cleanSpecies = (species || '').trim();
      const cleanSize = (size || '').trim();
      const cleanNotes = (notes || '').trim();

      if (!cleanName || !cleanSpecies || !cleanSize) {
        return res.status(400).json({ error: '請填寫毛孩名字、種類與體型' });
      }

      const inserted = await sql`
        INSERT INTO pets (user_id, name, species, size, notes)
        VALUES (${user.id}, ${cleanName}, ${cleanSpecies}, ${cleanSize}, ${cleanNotes})
        RETURNING id, name, species, size, notes, created_at
      `;
      return res.status(201).json({ pet: inserted[0] });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query.id);
      if (!id) {
        return res.status(400).json({ error: '缺少毛孩編號' });
      }
      const deleted = await sql`
        DELETE FROM pets
        WHERE id = ${id} AND user_id = ${user.id}
        RETURNING id
      `;
      if (deleted.length === 0) {
        return res.status(404).json({ error: '找不到這筆毛孩資料' });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: '伺服器錯誤，請稍後再試' });
  }
};
