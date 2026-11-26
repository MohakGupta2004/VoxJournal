import * as SQLite from 'expo-sqlite';
import { Entry, Folder, Job } from './types';

let database: SQLite.SQLiteDatabase | null = null;

const LATEST_VERSION = 1;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (database) return database;
  const db = await SQLite.openDatabaseAsync('voxjournal.db');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await migrate(db);
  database = db;
  return db;
}

async function migrate(db: SQLite.SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row ? row.user_version : 0;

  if (version < 1) {
    await db.execAsync(`
      CREATE TABLE folders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TEXT,
        updated_at TEXT
      );
      CREATE TABLE entries (
        id TEXT PRIMARY KEY,
        folder_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        audio_path TEXT NOT NULL,
        transcript TEXT,
        duration REAL,
        recorded_at TEXT,
        transcription_mode TEXT,
        transcription_status TEXT,
        created_at TEXT,
        updated_at TEXT
      );
      CREATE TABLE transcription_jobs (
        id TEXT PRIMARY KEY,
        entry_id TEXT UNIQUE REFERENCES entries(id) ON DELETE CASCADE,
        status TEXT,
        attempts INTEGER,
        last_error TEXT,
        created_at TEXT,
        updated_at TEXT
      );
      CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
      CREATE INDEX idx_entries_folder ON entries(folder_id);
      CREATE INDEX idx_entries_recorded ON entries(recorded_at);
      CREATE INDEX idx_jobs_status ON transcription_jobs(status);
    `);
  }

  await db.execAsync(`PRAGMA user_version = ${LATEST_VERSION}`);
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function now(): string {
  return new Date().toISOString();
}

// ---------- folders ----------

export async function getFolders(): Promise<Folder[]> {
  const db = await getDb();
  return db.getAllAsync<Folder>(
    `SELECT f.*, (SELECT COUNT(*) FROM entries e WHERE e.folder_id = f.id) AS entry_count
     FROM folders f ORDER BY f.created_at`
  );
}

export async function getFolder(id: string): Promise<Folder | null> {
  const db = await getDb();
  return db.getFirstAsync<Folder>('SELECT * FROM folders WHERE id = ?', id);
}

export async function createFolder(name: string): Promise<void> {
  const db = await getDb();
  const time = now();
  await db.runAsync(
    'INSERT INTO folders (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)',
    newId(), name, time, time
  );
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE folders SET name = ?, updated_at = ? WHERE id = ?', name, now(), id);
}

// Returns audio file names so the caller can delete the files.
export async function deleteFolder(id: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ audio_path: string }>(
    'SELECT audio_path FROM entries WHERE folder_id = ?', id
  );
  await db.runAsync('DELETE FROM folders WHERE id = ?', id);
  return rows.map(row => row.audio_path);
}

// ---------- entries ----------

export async function getEntriesByFolder(folderId: string): Promise<Entry[]> {
  const db = await getDb();
  return db.getAllAsync<Entry>(
    'SELECT * FROM entries WHERE folder_id = ? ORDER BY recorded_at DESC', folderId
  );
}

export async function getRecentEntries(limit: number): Promise<Entry[]> {
  const db = await getDb();
  return db.getAllAsync<Entry>(
    `SELECT e.*, f.name AS folder_name FROM entries e
     JOIN folders f ON f.id = e.folder_id
     ORDER BY e.recorded_at DESC LIMIT ?`, limit
  );
}

export async function getEntry(id: string): Promise<Entry | null> {
  const db = await getDb();
  return db.getFirstAsync<Entry>(
    `SELECT e.*, f.name AS folder_name FROM entries e
     JOIN folders f ON f.id = e.folder_id WHERE e.id = ?`, id
  );
}

export async function createEntry(
  folderId: string, title: string, audioPath: string, duration: number
): Promise<string> {
  const db = await getDb();
  const id = newId();
  const time = now();
  await db.runAsync(
    `INSERT INTO entries (id, folder_id, title, audio_path, transcript, duration, recorded_at,
       transcription_mode, transcription_status, created_at, updated_at)
     VALUES (?, ?, ?, ?, NULL, ?, ?, 'post', 'none', ?, ?)`,
    id, folderId, title, audioPath, duration, time, time, time
  );
  return id;
}

export async function renameEntry(id: string, title: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE entries SET title = ?, updated_at = ? WHERE id = ?', title, now(), id);
}

export async function saveTranscript(id: string, transcript: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE entries SET transcript = ?, updated_at = ? WHERE id = ?', transcript, now(), id);
}

export async function moveEntry(id: string, folderId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE entries SET folder_id = ?, updated_at = ? WHERE id = ?', folderId, now(), id);
}

export async function deleteEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM entries WHERE id = ?', id);
}

export async function setEntryStatus(id: string, status: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE entries SET transcription_status = ?, updated_at = ? WHERE id = ?', status, now(), id);
}

// ---------- search ----------

export async function searchEntries(text: string): Promise<Entry[]> {
  const db = await getDb();
  const pattern = '%' + text + '%';
  return db.getAllAsync<Entry>(
    `SELECT e.*, f.name AS folder_name FROM entries e
     JOIN folders f ON f.id = e.folder_id
     WHERE e.title LIKE ? OR e.transcript LIKE ? OR f.name LIKE ?
     ORDER BY e.recorded_at DESC LIMIT 100`,
    pattern, pattern, pattern
  );
}

// ---------- jobs ----------

// UNIQUE(entry_id) plus INSERT OR IGNORE prevents duplicate jobs.
export async function createJob(entryId: string): Promise<void> {
  const db = await getDb();
  const time = now();
  await db.runAsync(
    `INSERT OR IGNORE INTO transcription_jobs (id, entry_id, status, attempts, last_error, created_at, updated_at)
     VALUES (?, ?, 'pending', 0, NULL, ?, ?)`,
    newId(), entryId, time, time
  );
  await setEntryStatus(entryId, 'pending');
}

export async function getRunnableJobs(): Promise<Job[]> {
  const db = await getDb();
  // 'processing' jobs left over from a killed app are picked up again too.
  return db.getAllAsync<Job>(
    `SELECT * FROM transcription_jobs WHERE status IN ('pending', 'processing') ORDER BY created_at`
  );
}

export async function resetFailedJob(entryId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE transcription_jobs SET status = 'pending', updated_at = ? WHERE entry_id = ?`, now(), entryId
  );
  await setEntryStatus(entryId, 'pending');
}

export async function updateJob(
  id: string, status: string, attempts: number, lastError: string | null
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE transcription_jobs SET status = ?, attempts = ?, last_error = ?, updated_at = ? WHERE id = ?',
    status, attempts, lastError, now(), id
  );
}

export async function getJobByEntry(entryId: string): Promise<Job | null> {
  const db = await getDb();
  return db.getFirstAsync<Job>('SELECT * FROM transcription_jobs WHERE entry_id = ?', entryId);
}

// ---------- settings ----------

export async function getSetting(key: string, fallback: string): Promise<string> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  if (!row) return fallback;
  return row.value;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, value);
}
