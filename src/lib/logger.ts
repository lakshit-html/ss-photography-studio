import fs from 'fs';
import path from 'path';
import { getLogsDir } from './paths';
import { redactSecrets } from './crypto-vault';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface LogEntry {
  ts: string;
  level: LogLevel;
  category: string;
  studioId?: string;
  message: string;
}

const LOG_FILENAME = 'vowlens-studio.log';
const MAX_LOG_BYTES = 2 * 1024 * 1024;

function getLogFilePath(): string {
  const dir = getLogsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, LOG_FILENAME);
}

export function writeDiagnosticLog(
  level: LogLevel,
  category: string,
  message: string,
  studioId?: string
): void {
  const safeMsg = redactSecrets(String(message || ''));
  const entry: LogEntry = {
    ts: new Date().toISOString(),
    level,
    category,
    ...(studioId ? { studioId } : {}),
    message: safeMsg,
  };

  try {
    const filePath = getLogFilePath();
    if (fs.existsSync(filePath)) {
      const st = fs.statSync(filePath);
      if (st.size > MAX_LOG_BYTES) {
        const archivePath = path.join(path.dirname(filePath), 'vowlens-studio.prev.log');
        try {
          if (fs.existsSync(archivePath)) fs.unlinkSync(archivePath);
          fs.renameSync(filePath, archivePath);
        } catch {
          fs.writeFileSync(filePath, '', 'utf8');
        }
      }
    }
    fs.appendFileSync(filePath, JSON.stringify(entry) + '\n', 'utf8');
  } catch {
    // Non-fatal in read-only serverless containers
  }
}

export function readRecentDiagnosticLogs(limit = 120, studioId?: string): LogEntry[] {
  try {
    const filePath = getLogFilePath();
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8');
    const lines = raw.split(/\r?\n/).filter(Boolean);
    const parsed: LogEntry[] = [];
    for (let i = Math.max(0, lines.length - limit * 3); i < lines.length; i++) {
      try {
        const item = JSON.parse(lines[i]) as LogEntry;
        if (!studioId || !item.studioId || item.studioId === studioId) {
          parsed.push({
            ...item,
            message: redactSecrets(item.message),
          });
        }
      } catch {
        // ignore malformed line
      }
    }
    return parsed.slice(-limit).reverse();
  } catch {
    return [];
  }
}
