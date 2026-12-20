# Pear chat

A peer-to-peer desktop chat. Electron is the shell, a [Bare](https://github.com/holepunchto/bare) worker does the networking and storage, and the UI is React + Zustand. Peers find each other over Hyperswarm, and messages live in an Autobase-backed HyperDB, so there is no server and history survives a restart.

![Two windows chatting: bob joins with an invite, they chat, bob quits and restarts with his history intact](docs/demo.gif)

## What's in it

- **React + Zustand renderer.** The UI lives in `renderer/src` and is built with Vite. One Zustand store (`renderer/src/store.js`) holds everything the worker reports, and each component reads only the part it needs. The renderer is sandboxed and only talks to the worker through the preload bridge.
- **Display names and a live peer list.** A small presence protocol (described below) shows who's online, posts "alice joined" and "bob left" notices, and lets you rename yourself by clicking your name in the header. Your name and peer id are kept across restarts.
- **Persistent history.** This uses the Autobase + HyperDB chat room from part 2 of the [Pear getting-started series](https://docs.pears.com/p2p/getting-started/). Each peer appends to its own writer core, and Autobase merges every writer into one HyperDB view stored on disk. New peers join through a blind-pairing invite.

## Run it

Requires Node 22+.

```sh
npm install
npm start -- --storage /tmp/pear-alice --name alice
```

Click **Copy invite**, then start a second peer (in another terminal, or on another machine) with that invite:

```sh
npm start -- --storage /tmp/pear-bob --name bob --invite <paste invite>
```

You only need the invite the first time. After that, `npm start -- --storage /tmp/pear-bob` reopens the same room with all its history.

| Flag | |
| --- | --- |
| `--storage <dir>` | Where the Corestore and profile are kept. Each peer on the same machine needs its own. Defaults to Electron's `userData/app-storage`. |
| `--name <name>` | Display name. Saved, so you only need to pass it once. You can also change it in the app. |
| `--invite <z32>` | Join an existing room. Only used the first time a storage dir is opened. |
| `--reset` | Delete this peer's local history and profile before starting. |

### Scripts

- `npm run build` generates `spec/` from `schema.js` and builds the renderer into `renderer/dist`. `npm start` runs this for you.
- `npm run demo:gif` re-records `docs/demo.gif`. It opens two real windows, types into them with real key events, captures both, and encodes the GIF in pure JS (no ffmpeg needed).

## How it fits together

```
renderer (React + Zustand)      sandboxed, window.chat only
   │  ipcRenderer.invoke('chat:send', cmd)        ▲ 'chat:from-worker' (JSON event)
   ▼                                              │
electron/preload.js ─► electron/main.js + chat-window.js
   │  one JSON line per command                    ▲ one JSON line per event
   ▼  (worker stdin, Bare.IPC)                     │
workers/main.mjs  (Bare)
   ├── Hyperswarm ── per connection: Protomux
   │                   ├── Corestore replication (Autobase cores + view)
   │                   ├── blind-pairing (invites)
   │                   └── pear-chat/presence  ← display names / peer list
   └── ChatRoom (workers/chat-room.js)
         Autobase ─ apply() ─► HyperDB view (@pear-chat/messages, @pear-chat/invites)
```

Messages over IPC are newline-delimited JSON in both directions. One chunk can contain several events, so `chat-window.js` and the worker both split on newlines before parsing.

| Worker → renderer | |
| --- | --- |
| `self { id, name }` | Your stable peer id and current name |
| `status { status }` / `ready` / `error { message }` | Startup state (`pairing` while waiting for an invite to be accepted) |
| `invite { invite }` | Invite for the Copy invite button |
| `messages { messages }` | The latest 200 messages from the HyperDB view, oldest first |
| `peers { peers }` | Everyone currently online (not including you) |
| `peer-joined` / `peer-left` / `peer-renamed` | Presence changes, shown as notices in the timeline |

| Renderer → worker | |
| --- | --- |
| `add-message { text }` | Append a message to the Autobase |
| `set-name { name }` | Rename yourself and tell every connected peer |

### The presence protocol

`workers/presence.js` opens one extra [Protomux](https://github.com/holepunchto/protomux) channel, `pear-chat/presence`, on each Hyperswarm connection. It shares the same mux as Corestore replication and blind-pairing. The channel has one message type, JSON `{ name }`, which is sent when the channel opens and again whenever you rename yourself.

- A peer counts as **online** once its first `{ name }` arrives.
- A peer has **left** when the channel closes (socket dropped or app quit).
- A peer has **renamed** when a later `{ name }` differs from the last one.

Peer ids are the Hyperswarm public key. That key comes from `store.createKeyPair('pear-chat-swarm')`, so it stays the same across restarts. Each message stores the sender's id (`info.from`) along with their name at the time, which lets the UI mark your own messages and keep everyone's colors stable.

Presence is not stored. Messages are persisted; who's online is only known live.

### Persistence

`schema.js` (from part 2) defines the records, the HyperDB collections and the hyperdispatch operations, and generates them into `spec/`. `ChatRoom` creates an encrypted Autobase whose `apply` function sends each operation to the view. Everything is stored in the Corestore at `<storage>/corestore`. On restart, the view is read straight from disk, so history appears before any peer is online.

## Layout

```
electron/   main.js (CLI flags, quit handling), chat-window.js (window + worker), preload.js
workers/    main.mjs (entry), chat-room.js (Autobase/HyperDB), presence.js (names + peer list)
renderer/   index.html, src/ (React app, Zustand store, components)
scripts/    record-demo.js (GIF recorder)
schema.js   HyperSchema / HyperDB / hyperdispatch definitions → spec/
```

## Credits

Built on the [Pear getting-started](https://docs.pears.com/p2p/getting-started/) tutorial. The chat room and schema come from part 2 of that series.
