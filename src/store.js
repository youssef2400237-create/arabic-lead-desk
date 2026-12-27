import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const TABLES = `
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  external_id TEXT NOT NULL,
  day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL,
  kind TEXT,
  service TEXT,
  city TEXT,
  district TEXT,
  area_sqm REAL,
  budget_sar REAL,
  timeline TEXT,
  summary TEXT,
  score INTEGER,
  grade TEXT,
  score_reasons TEXT NOT NULL DEFAULT '[]',
  draft TEXT NOT NULL DEFAULT '',
  draft_problems TEXT NOT NULL DEFAULT '[]',
  final_reply TEXT NOT NULL DEFAULT '',
  decided_at TEXT,
  UNIQUE (source, external_id)
);
CREATE INDEX IF NOT EXISTS leads_by_status ON leads (status, id);
CREATE INDEX IF NOT EXISTS leads_by_day ON leads (day);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  lead_id INTEGER NOT NULL REFERENCES leads (id),
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS events_by_lead ON events (lead_id, id);
`;

export const ALL = -1;

const EDITABLE = new Set([
  'status', 'kind', 'service', 'city', 'district', 'area_sqm', 'budget_sar', 'timeline', 'summary',
  'score', 'grade', 'score_reasons', 'draft', 'draft_problems', 'final_reply', 'decided_at',
]);

export function dayIn(timeZone, date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

export function openStore({ path, timeZone, now = () => new Date() }) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;');
  db.exec(TABLES);

  const toLead = (row) => row && {
    ...row,
    score_reasons: JSON.parse(row.score_reasons),
    draft_problems: JSON.parse(row.draft_problems),
  };

  function log(leadId, actor, action, detail = '') {
    db.prepare('INSERT INTO events (lead_id, at, actor, action, detail) VALUES (?, ?, ?, ?, ?)')
      .run(leadId, now().toISOString(), actor, action, detail);
  }

  // onlyFrom: change the lead only while it is still in one of these states
  function update(id, fields, onlyFrom = null) {
    const names = Object.keys(fields);
    for (const name of names) if (!EDITABLE.has(name)) throw new Error(`Unknown column: ${name}`);
    let sql = `UPDATE leads SET ${names.map((name) => `${name} = ?`).join(', ')} WHERE id = ?`;
    const values = [...names.map((name) => fields[name]), id];
    if (onlyFrom) {
      sql += ` AND status IN (${onlyFrom.map(() => '?').join(', ')})`;
      values.push(...onlyFrom);
    }
    return db.prepare(sql).run(...values).changes === 1;
  }

  return {
    log,
    update,
    now,
    today: () => dayIn(timeZone, now()),
    close: () => db.close(),

    add({ source, externalId, name, phone, message }) {
      const at = now();
      const result = db.prepare(`
        INSERT INTO leads (source, external_id, day, created_at, name, phone, message, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'new')
        ON CONFLICT (source, external_id) DO NOTHING
      `).run(source, externalId, dayIn(timeZone, at), at.toISOString(), name, phone, message);
      if (result.changes === 0) {
        const { id } = db.prepare('SELECT id FROM leads WHERE source = ? AND external_id = ?').get(source, externalId);
        return { id, duplicate: true };
      }
      const id = Number(result.lastInsertRowid);
      log(id, 'system', 'received', source);
      return { id, duplicate: false };
    },

    get: (id) => toLead(db.prepare('SELECT * FROM leads WHERE id = ?').get(id)),
    events: (id) => db.prepare('SELECT * FROM events WHERE lead_id = ? ORDER BY id').all(id),
    withStatus: (statuses) => db.prepare(
      `SELECT * FROM leads WHERE status IN (${statuses.map(() => '?').join(', ')}) ORDER BY id`,
    ).all(...statuses).map(toLead),
    newest(limit = 200, statuses = []) {
      const where = statuses.length ? `WHERE status IN (${statuses.map(() => '?').join(', ')})` : '';
      return db.prepare(`SELECT * FROM leads ${where} ORDER BY id DESC LIMIT ?`).all(...statuses, limit).map(toLead);
    },
    countByStatus: () => Object.fromEntries(
      db.prepare('SELECT status, COUNT(*) AS count FROM leads GROUP BY status').all().map((row) => [row.status, row.count]),
    ),
    onDay: (day) => db.prepare('SELECT * FROM leads WHERE day = ? ORDER BY id').all(day).map(toLead),
    earlierFrom: (lead) => (lead.phone
      ? db.prepare('SELECT id, day FROM leads WHERE phone = ? AND id < ? ORDER BY id DESC LIMIT 5').all(lead.phone, lead.id)
      : []),

    forgetPeopleBefore(date) {
      const { changes } = db.prepare(`
        UPDATE leads SET external_id = 'forgotten-' || id, name = '', phone = '', message = '', summary = '',
          district = NULL, draft = '', draft_problems = '[]', final_reply = ''
        WHERE created_at < ? AND message <> ''
      `).run(date.toISOString());
      db.exec("UPDATE events SET detail = '' WHERE lead_id IN (SELECT id FROM leads WHERE message = '')");
      return changes;
    },
  };
}
