import { createApp } from './app.js'

const port = Number(process.env.PORT || 3001)
const production = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true'
const host = production ? '0.0.0.0' : '127.0.0.1'
const database = process.env.SQLITE_PATH || 'server/leadflow.sqlite'
const origin = process.env.CLIENT_URL ? new URL(process.env.CLIENT_URL).origin : undefined

if (production && !process.env.SQLITE_PATH) {
  console.warn('Using local SQLite. Set SQLITE_PATH on a mounted disk for persistent storage.')
}

const app = createApp(database, !production, origin)
app.listen(port, host, (error) => {
  if (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use.` : error.message)
    process.exitCode = 1
    return
  }
  console.log(`LeadFlow API on http://${host}:${port}`)
})
