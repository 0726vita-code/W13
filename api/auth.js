const crypto = require('crypto');
const {
  getSql,
  ensureTables,
  hashPassword,
  verifyPassword,
  getBearerToken,
  getUserFromRequest,
} = require('./_db');

module.exports = async function handler(req, res) {
  try {
    const sql = getSql();
    await ensureTables(sql);

    if (req.method === 'GET') {
      const user = await getUserFromRequest(req, sql);
      if (!user) {
        return res.status(401).json({ error: '尚未登入' });
      }
      return res.status(200).json({ user });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { action, username, password } = req.body || {};

    if (action === 'logout') {
      const token = getBearerToken(req);
      if (token) {
        await sql`DELETE FROM sessions WHERE token = ${token}`;
      }
      return res.status(200).json({ ok: true });
    }

    const cleanUser = (username || '').trim();
    if (!cleanUser || !password) {
      return res.status(400).json({ error: '請輸入帳號與密碼' });
    }

    if (action === 'register') {
      if (password.length < 4) {
        return res.status(400).json({ error: '密碼至少需要 4 個字元' });
      }
      const existing = await sql`SELECT id FROM users WHERE username = ${cleanUser} LIMIT 1`;
      if (existing.length > 0) {
        return res.status(409).json({ error: '這個帳號已經被註冊過了' });
      }
      const pwHash = hashPassword(password);
      const inserted = await sql`
        INSERT INTO users (username, password_hash)
        VALUES (${cleanUser}, ${pwHash})
        RETURNING id, username
      `;
      const user = inserted[0];
      const token = crypto.randomBytes(32).toString('hex');
      await sql`INSERT INTO sessions (token, user_id) VALUES (${token}, ${user.id})`;
      return res.status(201).json({ token, user });
    }

    if (action === 'login') {
      const rows = await sql`
        SELECT id, username, password_hash
        FROM users
        WHERE username = ${cleanUser}
        LIMIT 1
      `;
      const user = rows[0];
      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: '帳號或密碼錯誤' });
      }
      const token = crypto.randomBytes(32).toString('hex');
      await sql`INSERT INTO sessions (token, user_id) VALUES (${token}, ${user.id})`;
      return res.status(200).json({ token, user: { id: user.id, username: user.username } });
    }

    return res.status(400).json({ error: '無效的操作' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: '伺服器錯誤，請稍後再試' });
  }
};
