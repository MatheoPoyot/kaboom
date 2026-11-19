import pg from 'pg'

/** Without DATABASE_URL the demo quizzes still work; accounts, own quizzes and game snapshots are off. */
export const db = process.env.DATABASE_URL ? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 }) : null

// Without a listener, a dropped idle connection (Postgres restart) would crash the whole server.
db?.on('error', (e) => console.error('[db]', e.message))

export async function one<T = Record<string, any>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await db!.query(sql, params)).rows[0]
}
