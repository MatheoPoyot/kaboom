// Gives (or takes back with --remove) the moderator role: npm run admin -- you@example.org
import pg from 'pg'

const email = process.argv.find((a, i) => i > 1 && a.includes('@'))?.toLowerCase()
if (!process.env.DATABASE_URL || !email) throw new Error('Usage : DATABASE_URL=… npm run admin -- adresse@exemple.fr [--remove]')
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL })
const { rowCount } = await db.query('UPDATE users SET admin = $2 WHERE email = $1', [email, !process.argv.includes('--remove')])
await db.end()
console.log(rowCount ? `${email} : ${process.argv.includes('--remove') ? 'n’est plus modérateur' : 'est modérateur'}.` : `Aucun compte pour ${email}.`)
