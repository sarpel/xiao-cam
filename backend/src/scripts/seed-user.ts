import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { initDb } from '../db.js';

async function run(): Promise<void> {
  const [, , username, password] = process.argv;

  if (!username || !password) {
    throw new Error('Usage: tsx src/scripts/seed-user.ts <username> <password>');
  }

  const db = initDb();
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = db
    .prepare<{ username: string }, { id: string }>('SELECT id FROM users WHERE username = @username')
    .get({ username });

  if (existing) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, existing.id);
    return;
  }

  db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(
    nanoid(),
    username,
    passwordHash
  );
}

run().catch((error: unknown) => {
  process.stderr.write(`${(error as Error).message}\n`);
  process.exit(1);
});
