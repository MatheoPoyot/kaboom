// Runs, in order, the files of migrations/ that have not been run yet.
// Production: sudo -u postgres env DATABASE_URL=… OWNER_ROLE=kaboom_owner node src/server/migrate.ts
import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'

const DIR = new URL('../../migrations/', import.meta.url)
const LOCK = 7_2026_118 // one migration at a time, even if two deploys cross

export async function migrate(db: pg.Pool) {
  const client = await db.connect()
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK])
    // tables belong to the owner role, not to whoever runs the command
    if (process.env.OWNER_ROLE) await client.query(`SET ROLE ${client.escapeIdentifier(process.env.OWNER_ROLE)}`)
    // history lives in its own schema, where the app has no rights (it cannot erase it)
    await client.query(`CREATE SCHEMA IF NOT EXISTS migrations;
      CREATE TABLE IF NOT EXISTS migrations.done (name text PRIMARY KEY, done_at timestamptz NOT NULL DEFAULT now())`)
    const done = new Set((await client.query('SELECT name FROM migrations.done')).rows.map((m) => m.name))
    for (const name of (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue
      await client.query('BEGIN')
      try {
        await client.query(await readFile(new URL(name, DIR), 'utf8'))
        await client.query('INSERT INTO migrations.done (name) VALUES ($1)', [name])
        await client.query('COMMIT')
      } catch (e) {
        await client.query('ROLLBACK')
        throw new Error(`Migration ${name} refusée : ${(e as Error).message}`)
      }
      console.log(`[db] migration jouée : ${name}`)
    }
  } finally {
    await client.query('RESET ROLE; SELECT pg_advisory_unlock_all()').catch(() => {})
    client.release()
  }
}

if (import.meta.main) {
  if (!process.env.DATABASE_URL) throw new Error('Définissez DATABASE_URL.')
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL })
  await migrate(db)
  await db.end()
  console.log('Base à jour.')
}
