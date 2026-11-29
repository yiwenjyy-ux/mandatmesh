// Append-only JSONL event log shared by agents/facilitator; the dashboard renders it.
import { appendFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
mkdirSync(dir, { recursive: true });
export const EVENTS_FILE = join(dir, 'events.jsonl');

export function logEvent(source, type, data = {}) {
  const rec = { ts: new Date().toISOString(), source, type, ...data };
  appendFileSync(EVENTS_FILE, JSON.stringify(rec) + '\n');
  console.log(`[${source}] ${type}`, JSON.stringify(data));
  return rec;
}
