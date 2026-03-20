import Database from 'better-sqlite3';
import { join } from 'node:path';
import { config, ensureDataDirectories } from './config.js';
let dbInstance = null;
const schemaSql = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS recordings (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  date_folder TEXT NOT NULL,
  file_path TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration_sec INTEGER,
  file_size_bytes INTEGER,
  has_audio INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cron_start TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  enabled INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`;
export function initDb() {
    if (dbInstance) {
        return dbInstance;
    }
    ensureDataDirectories();
    const dbPath = join(config.dataDir, 'camapp.db');
    const db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.exec(schemaSql);
    dbInstance = db;
    return db;
}
export function getDb() {
    if (!dbInstance) {
        throw new Error('Database not initialized. Call initDb() first.');
    }
    return dbInstance;
}
export function closeDb() {
    if (dbInstance) {
        dbInstance.close();
        dbInstance = null;
    }
}
