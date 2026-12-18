import fs from "node:fs/promises";
import pool from "../lib/db.js";
import { hashPassword } from "../lib/session-token.js";

export async function initDatabase() {
  const sql = await fs.readFile(new URL("./schema.sql", import.meta.url), "utf8");
  for (const statement of sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    await pool.query(statement);
  }

  const password = process.env.ADMIN_PASSWORD;
  if (!password) return;
  const username = process.env.ADMIN_USERNAME || "admin";
  const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM users");
  if (total === 0) {
    await pool.execute(
      "INSERT INTO users (username, password, role) VALUES (?, ?, 'admin')",
      [username, hashPassword(password)],
    );
    console.log(`Seeded initial admin user "${username}"`);
  }
}
