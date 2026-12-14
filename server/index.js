import { createApp } from './app.js'

const app = createApp('server/leadflow.sqlite', process.env.NODE_ENV !== 'production')
app.listen(3001, '127.0.0.1', (error) => {
  if (error) {
    console.error(
      error.code === 'EADDRINUSE'
        ? 'Port 3001 is in use. If LeadFlow is already running, stop it with Ctrl+C before restarting.'
        : error.message,
    )
    process.exitCode = 1
    return
  }
  console.log('LeadFlow API on http://127.0.0.1:3001')
})
