import { randomUUID } from 'node:crypto';
import { courses, stages } from '../catalog.js';

const columns = ['name', 'course', 'stage', 'followup', 'notes'];
const schema = `CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY, workspace TEXT NOT NULL, name TEXT NOT NULL,
  course TEXT NOT NULL, stage TEXT NOT NULL, followup TEXT NOT NULL,
  notes TEXT NOT NULL, created_at TEXT NOT NULL
)`;
let pendingDatabase;

async function openDatabase() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: url, max: 3, connectionTimeoutMillis: 5000 });
    try {
      await pool.query(schema);
      return async (sql, values = []) =>
        (await pool.query(sql.replace(/\?/g, (_, offset) =>
          '$' + (sql.slice(0, offset).split('?').length)), values)).rows;
    } catch (error) {
      await pool.end();
      throw error;
    }
  }
  if (process.env.VERCEL) throw new Error('Missing database configuration');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(process.env.SQLITE_PATH || 'admissions.sqlite');
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec(schema);
  return (sql, values = []) => db.prepare(sql).all(...values);
}

function database() {
  pendingDatabase ??= openDatabase().catch(error => {
    pendingDatabase = undefined;
    throw error;
  });
  return pendingDatabase;
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

async function payload(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 8192) throw new Error('Body too large');
  }
  return JSON.parse(body);
}

function validate(body) {
  const data = columns.map(column => typeof body?.[column] === 'string' ? body[column].trim() : '');
  const [name, course, stage, date, notes] = data;
  if (!name || name.length > 80 || !courses.includes(course) || !stages.includes(stage) || notes.length > 500) return;
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date)) return;
  return data;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PUT, DELETE');
    return json(res, 405, { error: 'Method unavailable.' });
  }
  if (req.method !== 'GET' && !req.headers['content-type']?.startsWith('application/json')) {
    return json(res, 415, { error: 'JSON is required.' });
  }
  const cookie = req.headers.cookie?.match(/(?:^|;\s*)orane_workspace=([\da-f-]{36})(?:;|$)/);
  if (!cookie && req.method !== 'GET') return json(res, 409, { error: 'Refresh to open your workspace.' });
  const workspace = cookie?.[1] || randomUUID();
  if (!cookie) {
    const secure = process.env.VERCEL ? '; Secure' : '';
    res.setHeader('Set-Cookie', `orane_workspace=${workspace}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}`);
  }
  const id = new URL(req.url, 'http://localhost').searchParams.get('id');
  let data;
  if (req.method === 'POST' || req.method === 'PUT') {
    try { data = validate(await payload(req)); } catch { /* malformed request */ }
    if (!data) return json(res, 400, { error: 'Check the name, course, status and follow-up date.' });
  }

  try {
    const query = await database();
    if (req.method === 'GET') {
      return json(res, 200, await query('SELECT * FROM enquiries WHERE workspace = ? ORDER BY created_at DESC', [workspace]));
    }
    if (req.method === 'POST') {
      const [record] = await query(
        'INSERT INTO enquiries (id, workspace, name, course, stage, followup, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
        [randomUUID(), workspace, ...data, new Date().toISOString()]
      );
      return json(res, 201, record);
    }
    const rows = req.method === 'PUT'
      ? await query('UPDATE enquiries SET name=?, course=?, stage=?, followup=?, notes=? WHERE id=? AND workspace=? RETURNING id', [...data, id, workspace])
      : await query('DELETE FROM enquiries WHERE id=? AND workspace=? RETURNING id', [id, workspace]);
    return rows.length ? json(res, 200, rows[0]) : json(res, 404, { error: 'Enquiry not found.' });
  } catch (error) {
    console.error(error.message);
    return json(res, 503, { error: 'Database unavailable. Please try again.' });
  }
}
