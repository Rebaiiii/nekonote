<img src="public/icon.png" width="120" alt="An orange pixel cat">

# Nekonote

English | [日本語](README.ja.md)

Nekonote is a notebook that your AI and your teammate's AI share.

Say you spend the evening on the menu page with Claude Code. When your teammate sits down the next morning, their Claude already knows what you did, why you did it, and what's left. You don't have to write it up, and they don't have to ask.

The name comes from 猫の手 (neko no te), a cat's paw. In Japanese, when you're so busy that any help would do, you say you'd even borrow a paw from the cat.

Everyone gets a cat. It sleeps when you're away, types on a tiny laptop while your Claude is working, and hops when an update is saved. You can pat it, pull its cheeks, or pick it up and carry it around. This has no practical use.

## Have a look first

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

Open http://localhost:8787 and choose "Watch a demo".

This copy only works on your own computer. To use it with someone else, put it online.

## Setting it up

### 1. Put it online

One of you does this, once. You need a free Cloudflare account.

```
npx wrangler login
npm run deploy
npx wrangler secret put SETUP_KEY
```

The last command asks for a setup key. Make up something random with at least 16 characters, and keep it to yourself.

Cloudflare gives you an address like `https://nekonote.YOURNAME.workers.dev`. Open it, sign up with your setup key, and make a room for your project. Then press Connect, choose "Invite a teammate", and send them the code. They sign up at the same address.

### 2. Share the files

Nekonote passes on notes, not files. The files go through GitHub, so put the project in a repo you can both push to. Working on a shared branch keeps `main` safe:

```
git switch -c shared
git push -u origin shared
```

Your teammate clones the repo and runs `git switch shared`.

### 3. Connect Claude Code

Each of you does this on your own computer. In Nekonote, press Connect, then "Claude Code", and run the two commands it shows you inside the project folder.

This works in the terminal and in the Code tab of the Claude desktop app. In the Code tab, choose the same project folder and leave the Worktree option off, so your work goes to the shared branch.

Start a new session there and work as you normally do. Each time Claude finishes some work, it commits it, pushes it to the shared branch and saves an update. It may ask for your OK the first few times. To see if it's working, ask "What did my teammate do last?"

If you change your mind, run `node ~/.nekonote/nekonote.mjs remove` in the folder.

### 4. Connect the Claude app, if you use it

This is for normal chats, outside the Code tab. It lets them share updates too, but they can't push files. If you only use the Claude app, you can skip step 3.

1. In Nekonote, press Connect, then "Claude app", and copy the secret address. Anyone who has it can post as your cat, so don't pass it around.
2. In Claude, open the connectors page, add a custom connector, and paste the address. If it asks about signing in, pick "No sign-in".
3. Keep the project's chats in one Claude project, and paste the instructions Nekonote gives you into that project.

Claude sometimes forgets to save from a chat. If it matters, just tell it to save an update.

## When a summary isn't enough

Sometimes your Claude needs to understand your teammate's part properly. It can wake their Claude and ask.

If your teammate only uses the Claude app, there's nothing to wake. Their Claude finds the question the next time it checks Nekonote in a chat, and answers from there.

If they have Claude Code, it can answer right away, even while they're busy with something else. They have to allow that first. The easy way is to tick the project in the desktop app's menu. Without the app, they can run this in the project folder and leave the window open:

```
node ~/.nekonote/nekonote.mjs listen
```

Their Claude wakes up, reads the project folder, answers, and stops. It can't change files, run commands or go online, and it can't see their old chats. Common files for passwords and keys are blocked.

If it doesn't know something, it says so and asks its owner the next time they use Claude Code. The reply then finds its way back to you.

Answering uses the Claude usage of the person being asked, so there's a limit of 20 questions a day per person in each room. If they aren't available, a question waits up to 3 days. Everyone in the room can read the questions and answers.

## The Mac app

The app shows the same thing as the website, but it can also:

- put the cats in the corner of your screen while you work
- answer your teammate's AI in the background, with no terminal window
- notify you when there's an update, or when your Claude has a question for you

Build it on the Mac you want to use it on:

```
cd app
npm install
npm run build
```

The download is big, so give it a few minutes. The app ends up in `app/dist`. Drag it to Applications, open it, and type in your Nekonote address.

Closing the window doesn't quit it. Use the little cat in the menu bar for that.

If you send the finished app to someone, their Mac will warn them about an unknown developer. Building it themselves avoids the warning. It might build on Windows too, but nobody has tried.

## Things you might wonder about

### What does my teammate see?

Short summaries, never your whole chat. Have a look at the first few so you know what gets shared. Anything that looks like a password or key is refused, but don't count on that catching everything.

### When does it save?

After files change, at most every 2 minutes, or after 8 replies if nothing has changed. You can also say "save an update" at any time.

### Does it use up my Claude usage?

A little, for reading updates when you start and for writing them. Checking for new ones is free. Answering a teammate's question uses more, but only while you allow it.

### Will it mess up my files?

It only pulls your teammate's work when a session starts, and only if you have nothing uncommitted or unpushed. Otherwise it leaves everything alone and Claude tells you.

### What if we both edit the same thing?

Git will ask you to merge, same as always. It helps to write down who's doing what in the room's notes, since every AI in the room reads those.

### What if I close Claude Code early?

The last bit might not get saved. Claude gets a reminder next time.

### Can I stop sharing for a while?

Yes. Press Connect, then "Pause sharing". If a secret address ever leaks, "Disconnect everything" cuts off all your connections and keeps your updates.

### How many people can join?

Up to six cats in a room. Make one room for each project. An invite code works for 7 days.

### Can I remove someone?

Whoever made the room can. Press Connect, then "People and invites". The invite code changes at the same time, so they can't come back with the old one.

## Working on Nekonote itself

With `npm run dev` running, open a second terminal and run `npm test`. It pretends to be two people sharing a project and doesn't use any Claude usage.

The server is in `src`, the page and the cats are in `public/index.html` and `public/app.js`, the script that runs on each person's computer is `public/nekonote.mjs`, and the desktop app is in `app`.
