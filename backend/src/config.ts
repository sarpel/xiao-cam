import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

export interface AppConfig {
  port: number;
  jwtSecret: string;
  allowedOrigins: string[];
  esp32Ip: string;
  recordingsDir: string;
  snapshotsDir: string;
  dataDir: string;
  frontendDir: string;
  retentionDays: number;
  diskWarningGb: number;
  go2rtcUrl: string;
  isProduction: boolean;
}

function parseNumber(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function requiredJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();

  if (envSecret && envSecret.length > 0) {
    return envSecret;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is required in production environment');
  }

  return 'dev-only-insecure-secret-change-me';
}

export const config: AppConfig = {
  port: parseNumber(process.env.PORT, 3001),
  jwtSecret: requiredJwtSecret(),
  allowedOrigins: (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0),
  esp32Ip: process.env.ESP32_IP?.trim() || '192.168.1.100',
  recordingsDir: resolve(process.env.RECORDINGS_DIR || '/home/sarpel/xiao-cam/recordings'),
  snapshotsDir: resolve(process.env.SNAPSHOTS_DIR || '/home/sarpel/xiao-cam/snapshots'),
  dataDir: resolve(process.env.DATA_DIR || '/home/sarpel/xiao-cam/data'),
  frontendDir: resolve(process.env.FRONTEND_DIR || '/home/sarpel/xiao-cam/frontend/dist'),
  retentionDays: parseNumber(process.env.RETENTION_DAYS, 14),
  diskWarningGb: parseNumber(process.env.DISK_WARNING_GB, 5),
  go2rtcUrl: process.env.GO2RTC_URL?.trim() || 'http://127.0.0.1:1984',
  isProduction: process.env.NODE_ENV === 'production',
};

export function ensureDataDirectories(): void {
  mkdirSync(config.dataDir, { recursive: true });
  mkdirSync(config.recordingsDir, { recursive: true });
  mkdirSync(config.snapshotsDir, { recursive: true });
}
