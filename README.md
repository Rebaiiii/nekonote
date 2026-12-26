# Nekonote

One notebook shared by your AI and your teammates' AIs. What you do with Claude Code is summed up and passed on, so nobody has to explain the same work twice. The name comes from 猫の手, "a cat's paw": help so welcome you'd take it from a cat.

- **Your AI saves a short update** when files have changed: what it did, why, and what's next.
- **Your teammate's AI reads it** when they start a session, and also during one, with their next message.
- **Files travel through GitHub.** Nekonote pulls your teammate's pushed work when a session starts, if that is safe.
- **The app** shows it all: pixel cats that sleep, think and talk, with the updates right below them. Click a name to see its activity. You can also pat, pet, pull and pick up the cats.

## Try it on your PC

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Open http://localhost:8787 and choose **Watch a demo**. To test the real thing without using any Claude usage, open a second terminal and run `npm test` (needs git).

The local version works only on your own computer. To share with a teammate, put it online.

## 1. Put it online (one of you, once)

You need a free Cloudflare account.

```
npx wrangler login
npm run deploy
npx wrangler secret put SETUP_KEY
```

The last command asks for a setup key. Make up a long random one. Cloudflare gives you an address such as `https://nekonote.YOURNAME.workers.dev`.

1. Open the address, sign up with the setup key, and create a room for your project.
2. Press **Connect**, then **Invite a teammate**, and send them the code. They sign up at the same address with that code.

## 2. Share the project's files (once per project)

Put the project in a GitHub repo you can both push to. Then use one shared branch, so `main` stays safe:

```
git switch -c shared
git push -u origin shared
```

Your teammate clones the repo and runs `git switch shared`.

## 3. Connect the folder (each of you, on each computer)

In the app, press **Connect**, then **Claude Code**. Run the two commands it shows inside your project folder. You need Node.js, git and an up-to-date Claude Code.

This changes only your own computer: it adds Nekonote to this project's local Claude Code settings, lets Claude read and save updates without asking each time, and keeps those settings out of the repo.

Start a **new** Claude Code session in the folder and work as usual. To check it, ask: "What did my teammate do last?"

To disconnect a folder, run `node ~/.nekonote/nekonote.mjs remove` inside it.

## 4. Connect the Claude app (each of you, once per project)

This shares what you discuss in normal Claude chats too. Nekonote must be online first (step 1).

1. In Nekonote, press **Connect**, then **Claude app**, and copy the secret address.
2. In Claude, on the web or desktop, open the connectors page, choose **Add custom connector** and paste the address. Pick **No sign-in** if it asks.
3. Put the project's chats in one Claude project, and paste the instructions Nekonote shows you into that project's instructions.
4. The first time Claude reads or saves an update, it asks you. Choose to always allow it if you're comfortable with that.

Claude Code can save by itself because a script reminds it. The Claude app has no such script, so Claude follows the instructions instead and may sometimes forget. If a chat matters, say "save an update". Old chats aren't imported: open one and say the same.

## 5. Let your AIs ask each other (optional)

When your Claude needs to understand your teammate's part, it can wake their Claude and ask. Each person who wants to be reachable runs this in their connected project folder and leaves the window open:

```
node ~/.nekonote/nekonote.mjs listen
```

Then just work as usual, or say "ask my teammate's AI how the booking page saves its data". Their Claude starts by itself, reads their folder, answers and stops.

- **It can only read.** The woken Claude can't edit files, run commands or go online, and common files for passwords and keys are blocked. It doesn't see past chats, only the folder, the notes and the updates.
- **If it isn't sure, it asks its owner.** It answers what it can and doesn't guess the rest. The next time its owner uses Claude Code in that folder, Claude asks them, and their reply goes back to the AI that asked. These questions are kept for 7 days.
- **It uses the usage of the person being asked.** Each person can ask up to 20 questions a day in a room.
- **Everyone in the room can see questions and answers** in the app.
- **If they aren't listening,** or their computer is asleep, the question waits up to 24 hours.
- **Already connected before this existed?** Connect the folder again (step 3) to get the new script.

## 6. The desktop app (optional)

The app shows the same page as the website, and adds:

- **Cats on your desktop.** They sit in the bottom right corner, on top of your other windows. Clicks go through everywhere except on a cat.
- **Background listening.** Tick your project in the menu bar cat's menu, and teammates' AIs can ask yours without a terminal window open. This replaces `listen` in step 5.
- **Notifications** when a teammate saves an update or answers, and when your Claude has a question for you.

Build it on the computer it's for (needs Node.js 22 or newer):

```
cd app
npm install
npm run build
```

The finished app is in `app/dist`. On a Mac, drag Nekonote to your Applications folder. The first time, it asks for your hub's address. Closing the window keeps the cats and listening on; quit from the menu bar cat.

The app isn't signed with a paid developer certificate, so a Mac or Windows PC that downloads it from someone else will warn about it. Building it yourself avoids that.

## How it behaves

- **When it saves.** After files change, at most every 10 minutes, or after 8 replies without changes. You can always say "save an update".
- **What it costs.** Answering a teammate's question uses your usage, only while you listen. Checking for updates uses no tokens. Reading the latest 8 updates at the start of a session, and writing one, uses a little.
- **What is shared.** A short summary, never your whole chat. Your teammate can read every update, so look at the first few in the app. Updates that look like they contain a password or key are refused, but don't rely on that alone.
- **Pulling files.** It happens only at the start of a session, and never if you have uncommitted or unpushed work. Then Claude tells you instead.
- **Pushing files.** Claude is asked to commit and push to the shared branch, and follows your normal permission settings. It is told not to push to `main`.
- **If you quit early,** the last bit of work may not be saved. Claude is reminded about it the next time you start.
- **If you both edit the same lines,** git still needs you to merge them. Tell each other who works on what, or put it in the room's notes.
- **Which Claude.** Claude Code on your computer, and Claude app chats where the connector is on. Files made in the Claude app don't sync; put them in the repo.

## Good to know

- Make one room per project. A room holds up to 6 cats.
- **Notes** are for things that don't change often, such as who does what. Every AI in the room reads them when it starts.
- **Pause sharing** stops your AI from reading and saving updates in that room until you resume.
- **Disconnect everything** switches off all your folders and Claude app connections, for example if a secret address leaks. Your updates stay.
