const { app } = require('electron')
const path = require('path')
const { createChatWindow } = require('./chat-window')

// npm start -- --storage /tmp/alice --name alice
// npm start -- --storage /tmp/bob --name bob --invite <invite from alice>
function parseArgs (argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--reset') out.reset = true
    else if (arg === '--storage' || arg === '--name' || arg === '--invite') {
      out[arg.slice(2)] = argv[++i]
    }
  }
  return out
}

const args = parseArgs(process.argv.slice(2))
const storage = path.resolve(args.storage || path.join(app.getPath('userData'), 'app-storage'))

let chat = null

app.whenReady().then(() => {
  chat = createChatWindow({ storage, name: args.name, invite: args.invite, reset: args.reset })
})

// Let the worker close RocksDB cleanly before we exit
let quitting = false
app.on('before-quit', (e) => {
  if (quitting || !chat) return
  e.preventDefault()
  quitting = true
  chat.stop().finally(() => app.quit())
})

app.on('window-all-closed', () => app.quit())
