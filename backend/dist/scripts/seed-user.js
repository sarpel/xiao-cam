import bcrypt from 'bcryptjs';
import { nanoid } from 'nanoid';
import { initDb } from '../db.js';
async function run() {
    const [, , username, password] = process.argv;
    if (!username || !password) {
        throw new Error('Usage: tsx src/scripts/seed-user.ts <username> <password>');
    }
    const db = initDb();
    const passwordHash = await bcrypt.hash(password, 12);
    const existing = db
        .prepare('SELECT id FROM users WHERE username = @username')
        .get({ username });
    if (existing) {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, existing.id);
        return;
    }
    db.prepare('INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)').run(nanoid(), username, passwordHash);
}
run().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
});
