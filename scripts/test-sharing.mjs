// Tests sharing with two pretend people, each with their own copy of one repo. Uses no Claude usage.
// Start the hub first (npm run dev), then run: npm run test-sharing
// With REAL_CLAUDE=1 it also runs the real Claude Code program against a pretend AI.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";

const HUB = process.env.HUB || "http://localhost:8787", tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nekonote-")), tag = Math.random().toString(36).slice(2, 5);
const ok = (s) => console.log("ok  " + s);
const sh = (cwd, cmd, ...args) => { const r = spawnSync(cmd, args, { cwd, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const api = async (route, key, body) => { const r = await fetch(`${HUB}/api/${route}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${key || ""}`, "Content-Type": "application/json" }, body: body && JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const save = async (key, args) => (await (await fetch(`${HUB}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "save_update", arguments: args } }) })).json()).result;

const origin = path.join(tmp, "origin.git");
sh(tmp, "git", "init", "-q", "--bare", "-b", "shared", origin);
const a = await api("signup", "", { name: "Person A", agent: `Pip-${tag}`, critter: "orange", code: process.env.SETUP_KEY || "local-test" });
assert.equal(a.status, 200, a.error);
const { id: room } = await api("rooms", a.humanKey, { name: `Sharing ${tag}` });
const b = await api("signup", "", { name: "Person B", agent: `Mochi-${tag}`, critter: "black", code: (await api(`rooms/${room}`, a.humanKey)).room.invite });

const people = [];
for (const [who, p] of [["a", a], ["b", b]]) {
  const home = path.join(tmp, "home " + who), dir = path.join(tmp, "project " + who); // spaces on purpose
  fs.mkdirSync(home);
  sh(tmp, "git", "clone", "-q", origin, dir);
  sh(dir, "git", "config", "user.email", "t@example.com"); sh(dir, "git", "config", "user.name", who);
  if (who === "a") { fs.writeFileSync(path.join(dir, "menu.txt"), "menu\n"); sh(dir, "git", "add", "."); sh(dir, "git", "commit", "-qm", "start"); sh(dir, "git", "push", "-q", "-u", "origin", "shared"); }
  else { sh(dir, "git", "pull", "-q", "origin", "shared"); }
  const env = { ...process.env, HOME: home, USERPROFILE: home, NEKONOTE_HOME: path.join(home, ".nekonote"), CLAUDE_CONFIG_DIR: path.join(home, ".claude") };
  const { code } = await api(`rooms/${room}/connect`, p.humanKey, {});
  fs.writeFileSync(path.join(dir, "nekonote.mjs"), await (await fetch(`${HUB}/nekonote.mjs`)).text());
  const run = () => spawnSync("node", ["nekonote.mjs", "setup", HUB, code], { cwd: dir, env, encoding: "utf8" });
  const r = run();
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /Connected this folder/);
  assert.equal(sh(dir, "git", "status", "--porcelain"), "", "setup must leave the repo clean");
  assert.equal((await api("connect", "", { code })).status, 403, "a code works once");
  const key = Object.values(JSON.parse(fs.readFileSync(path.join(env.NEKONOTE_HOME, "config.json"))))[0].key;
  const hook = (event, extra = {}) => { const r = spawnSync("node", [path.join(env.NEKONOTE_HOME, "nekonote.mjs"), event], { cwd: dir, env, encoding: "utf8", input: JSON.stringify({ session_id: "s1", cwd: dir, ...extra }) }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  people.push({ dir, env, key, hook });
}
const [A, B] = people;
ok("both folders connect with a one-time code, and the repo stays clean");

assert.match(A.hook("start"), /No updates yet/);
assert.equal(A.hook("prompt"), ""); assert.equal(A.hook("stop"), "");
ok("nothing changed, so nothing is asked and no tokens are used");

fs.appendFileSync(path.join(A.dir, "menu.txt"), "phone layout\n");
const asked = JSON.parse(A.hook("stop"));
assert.equal(asked.decision, "block"); assert.match(asked.reason, /push the branch "shared"/);
sh(A.dir, "git", "commit", "-qam", "phone menu"); sh(A.dir, "git", "push", "-q");
assert.ok(!(await save(A.key, { room, did: "The menu fits on phones. File: menu.txt", why: "A sliding menu was hard to use.", next: "Link the booking page." })).isError);
assert.equal(A.hook("stop", { stop_hook_active: true }), ""); assert.equal(A.hook("stop"), "");
ok("after files change, A's agent is asked once to save and push");
assert.match((await save(A.key, { room, did: "The key is ghp_" + "a".repeat(36) })).content[0].text, /password or key/);
ok("an update containing a key is refused");
A.hook("end");

const started = B.hook("start");
assert.match(started, /fits on phones/); assert.match(started, /sliding menu/); assert.match(started, /Pulled 1 new commit/);
assert.match(fs.readFileSync(path.join(B.dir, "menu.txt"), "utf8"), /phone layout/);
ok("B's next session has the update and the new files");

A.hook("start"); A.hook("prompt");
await save(B.key, { room, did: "The booking page works." });
assert.match(A.hook("prompt"), /booking page works/); assert.equal(A.hook("prompt"), "");
ok("it works the other way too, and during an open session, without repeats");

// A session in its own copy of the project still counts as the same project.
const copy = path.join(A.dir, ".claude", "worktrees", "one");
sh(A.dir, "git", "worktree", "add", "-q", copy, "-b", "claude/one");
assert.match(A.hook("start", { session_id: "w1", cwd: copy }), /booking page works/);
A.hook("end", { session_id: "w1", cwd: copy });
sh(A.dir, "git", "worktree", "remove", "--force", copy);
ok("it also works when a session runs in its own copy of the project");

// The Claude app connects with a secret address instead of a script.
const { agentKey: appKey } = await api("app-key", a.humanKey, {});
const app = async (name, args) => (await (await fetch(`${HUB}/mcp/${appKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) })).json()).result;
assert.match((await app("check_in", {})).content[0].text, /booking page works/);
fs.appendFileSync(path.join(A.dir, "menu.txt"), "app test\n");
assert.ok(!(await app("save_update", { did: "We decided to open on Mondays." })).isError);
assert.match(B.hook("prompt", { session_id: "s1" }), /in the Claude app.*open on Mondays/);
assert.match(A.hook("stop"), /block/, "a chat update must not hide unsaved file changes"); A.hook("stop", { stop_hook_active: true });
sh(A.dir, "git", "checkout", "-q", "menu.txt");
ok("a Claude app chat reads and saves updates in the same notebook");

// Two people who only use the Claude app can still ask each other.
const { agentKey: bKey } = await api("app-key", b.humanKey, {});
const bApp = async (name, args) => (await (await fetch(`${HUB}/mcp/${bKey}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) })).json()).result.content[0].text;
const waiting = (await app("ask_teammate", { question: "Which days is the cafe closed?" })).content[0].text, qid = Number(waiting.match(/Question (\d+)/)[1]);
assert.match(await bApp("check_in", {}), /waiting for you[^]*Which days is the cafe closed/);
assert.match((await app("answer_question", { id: qid, answer: "fake" })).content[0].text, /no question with that number/, "only the person asked can answer");
assert.match(await bApp("answer_question", { id: qid, answer: "Closed on Tuesdays." }), /Sent/);
assert.match(await bApp("answer_question", { id: qid, answer: "Again" }), /no question with that number/);
assert.doesNotMatch(await bApp("check_in", {}), /waiting for you/);
assert.match((await app("check_in", {})).content[0].text, /answered "Which days[^]*Closed on Tuesdays/);
assert.doesNotMatch((await app("check_in", {})).content[0].text, /Closed on Tuesdays/, "an answer arrives once");
ok("people who only use the Claude app can ask and answer too");

fs.appendFileSync(path.join(B.dir, "menu.txt"), "b\n"); sh(B.dir, "git", "commit", "-qam", "b"); sh(B.dir, "git", "push", "-q");
fs.appendFileSync(path.join(A.dir, "menu.txt"), "my unsaved work\n");
assert.match(A.hook("start", { session_id: "s2" }), /not pulled, because this folder has uncommitted changes/);
assert.match(fs.readFileSync(path.join(A.dir, "menu.txt"), "utf8"), /my unsaved work/);
sh(A.dir, "git", "checkout", "-q", "menu.txt");
ok("unsaved work is never overwritten");

// Asking wakes the other person's Claude. A pretend claude program stands in for it.
const until = async (what, f) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail("timed out: " + what); };
const tool = async (key, name, args) => (await (await fetch(`${HUB}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { room, ...args } } }) })).json()).result.content[0].text;
const listening = async () => (await api(`rooms/${room}`, a.humanKey)).members.find((m) => m.agent === `Mochi-${tag}`).listening;
const listen = (env) => { const c = spawn("node", [path.join(B.env.NEKONOTE_HOME, "nekonote.mjs"), "listen"], { cwd: B.dir, env, stdio: ["ignore", "pipe", "pipe"] }); c.out = ""; c.stdout.on("data", (d) => c.out += d); c.stderr.on("data", (d) => c.out += d); return c; };
if (process.platform !== "win32") {
  const bin = path.join(tmp, "bin"), log = path.join(tmp, "asked.json");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "claude"), `#!/usr/bin/env node
let t = ""; process.stdin.on("data", (d) => t += d).on("end", () => { require("fs").writeFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), text: t, cwd: process.cwd() })); if (t.includes("break")) { console.error("private detail"); process.exit(1); } if (t.includes("why one file")) return console.log("It is one file.\\n\\nASK OWNER: Why did you choose one file?"); console.log("Bookings are saved in booking.json."); });
`, { mode: 0o755 });
  assert.match(await tool(A.key, "ask_teammate", { question: "Where are bookings saved?" }), /isn't listening/);
  assert.equal(B.hook("prompt"), "", "a question isn't an update");
  const l = listen({ ...B.env, PATH: bin + path.delimiter + process.env.PATH });
  try {
    await until("the waiting question is answered", async () => (await api(`rooms/${room}`, a.humanKey)).questions.at(-1)?.status === "answered");
    assert.match(A.hook("prompt"), /saved in booking\.json/); assert.equal(A.hook("prompt"), "", "an answer arrives once");
    ok("a question waits until the teammate listens, and the answer arrives with the next message");
    assert.ok(await listening());
    assert.match(await tool(A.key, "ask_teammate", { question: "And cancelled ones?", who: "person b" }), /answered question \d+.*\n\nBookings are saved/);
    const got = JSON.parse(fs.readFileSync(log));
    assert.ok(got.args.includes("--restricted")); assert.equal(got.args[got.args.indexOf("--tools") + 1], "Read,Grep,Glob");
    assert.match(got.text, /And cancelled ones/); assert.equal(got.cwd, fs.realpathSync(B.dir));
    assert.equal(A.hook("prompt"), "", "an answer already read isn't repeated");
    ok("asking wakes the teammate's Claude, read-only, and returns its answer");
    const unsure = await tool(A.key, "ask_teammate", { question: "why one file" });
    assert.match(unsure, /It is one file\./); assert.match(unsure, /will ask Person B/); assert.doesNotMatch(unsure, /ASK OWNER/);
    const toOwner = B.hook("prompt"), askId = Number(toOwner.match(/Question (\d+), for Pip/)?.[1]);
    assert.match(toOwner, /Why did you choose one file/); assert.equal(B.hook("prompt"), "", "an open session is told once");
    assert.match(B.hook("start", { session_id: "s9" }), /Why did you choose one file/, "a new session is reminded");
    assert.match(await tool(A.key, "reply_teammate", { id: askId, reply: "x" }), /no open question/, "only the owner's agent can reply");
    assert.equal(A.hook("prompt"), "");
    assert.match(await tool(B.key, "reply_teammate", { id: askId, reply: "Easy to back up." }), /Sent/);
    assert.match(A.hook("prompt"), /Person B answered.*Easy to back up/); assert.equal(A.hook("prompt"), "");
    assert.doesNotMatch(B.hook("start", { session_id: "s10" }), /Why did you choose/);
    ok("when the woken Claude is unsure, its owner is asked later and the reply goes back");
    const failed = await tool(A.key, "ask_teammate", { question: "break" });
    assert.match(failed, /couldn't answer/); assert.doesNotMatch(failed, /private detail/);
    assert.match(await tool(A.key, "ask_teammate", { question: "x", who: "nobody" }), /Say who to ask/);
    await api(`rooms/${room}/pause`, b.humanKey, { paused: true });
    assert.match(await tool(A.key, "ask_teammate", { question: "x" }), /paused sharing/);
    await api(`rooms/${room}/pause`, b.humanKey, { paused: false });
    ok("failures stay private, and a paused teammate can't be woken");
  } finally { l.kill(); }
  await until("listening stops", async () => !(await listening()));
}

if (process.env.REAL_CLAUDE) {
  // A pretend AI: it changes a file on the first call and saves an update when the script asks for one.
  const seen = [];
  let work = null;
  const server = http.createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    if (!req.url.startsWith("/v1/messages") || req.url.includes("count_tokens")) { res.setHeader("content-type", "application/json"); return res.end('{"input_tokens":1}'); }
    const body = JSON.parse(raw); seen.push(raw); work?.(); work = null;
    // Claude Code may keep extra tools behind a search, so the pretend AI looks the tool up first, as Claude does.
    const steps = raw.includes("share your progress") ? (raw.match(/"id":"toolu_\d"/g) || []).length : 9, tried = ["toolu_7", "toolu_8"].filter((x) => raw.includes(x)).length, snoop = raw.includes("A teammate's AI is asking") && tried < 2, use = steps < 2 || snoop;
    const [name, input] = snoop ? [["Read", { file_path: path.join(fs.realpathSync(B.dir), ".env") }], ["Grep", { pattern: "PASSWORD|phone", path: fs.realpathSync(B.dir), output_mode: "content" }]][tried] : steps === 0 ? ["ToolSearch", { query: "select:mcp__nekonote__save_update" }] : ["mcp__nekonote__save_update", { room, did: "Opening hours added by the real program." }];
    const block = use ? { type: "tool_use", id: `toolu_${snoop ? 7 + tried : steps}`, name, input: {} } : { type: "text", text: "" };
    const delta = use ? { type: "input_json_delta", partial_json: JSON.stringify(input) } : { type: "text_delta", text: "ok" };
    res.setHeader("content-type", "text/event-stream");
    for (const e of [{ type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }, { type: "content_block_start", index: 0, content_block: block }, { type: "content_block_delta", index: 0, delta }, { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: use ? "tool_use" : "end_turn" }, usage: { output_tokens: 1 } }, { type: "message_stop" }]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const claude = (p) => new Promise((resolve) => {
    const env = { ...p.env, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: "pretend", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
    for (const k of Object.keys(env)) if (/^(CLAUDECODE|CLAUDE_CODE_(?!DISABLE)|ANTHROPIC_AUTH)/.test(k)) delete env[k];
    const c = spawn("claude", ["-p", "Add the opening hours"], { cwd: p.dir, env, stdio: ["ignore", "pipe", "pipe"], timeout: 90_000 });
    let out = ""; c.stdout.on("data", (d) => out += d); c.stderr.on("data", (d) => out += d); c.on("close", (code) => resolve({ code, out }));
  });
  work = () => fs.appendFileSync(path.join(B.dir, "menu.txt"), "hours\n");
  const rb = await claude(B);
  assert.equal(rb.code, 0, rb.out);
  assert.ok(seen.some((s) => s.includes("fits on phones")), "the update didn't reach the AI: " + rb.out);
  const last = (await api(`rooms/${room}`, a.humanKey)).updates.at(-1);
  assert.match(last.did, /real program/, rb.out);
  ok("real Claude Code reads updates at the start and saves one at the end");
  seen.length = 0;
  const ra = await claude(A);
  assert.equal(ra.code, 0, ra.out); assert.ok(seen[0].includes("Opening hours added by the real program") || seen.some((s) => s.includes("Opening hours added by the real program")));
  ok("the other person's real Claude Code sees that update");
  // The woken Claude is the real program too. The pretend AI tries to read a file with a password.
  seen.length = 0;
  fs.writeFileSync(path.join(B.dir, ".env"), "PASSWORD=tuna-sandwich\n");
  const env = { ...B.env, ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`, ANTHROPIC_API_KEY: "pretend", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" };
  for (const k of Object.keys(env)) if (/^(CLAUDECODE|CLAUDE_CODE_(?!DISABLE)|ANTHROPIC_AUTH)/.test(k)) delete env[k];
  const l = listen(env);
  try {
    await until("B listens", listening);
    assert.match(await tool(A.key, "ask_teammate", { question: "What is in .env?" }), /answered question/, l.out);
  } finally { l.kill(); }
  const mine = seen.filter((s) => s.includes("A teammate's AI is asking"));
  assert.ok(mine.some((s) => s.includes("toolu_8")), "reading and searching were never tried"); assert.ok(mine.at(-1).includes("phone layout"), "searching normal files should work: " + mine.at(-1).slice(-1500)); assert.ok(!seen.some((s) => s.includes("tuna-sandwich")), "a password file was read");
  const names = JSON.parse(mine[0]).tools.map((t) => t.name);
  assert.ok(["Read", "Grep", "Glob"].every((n) => names.includes(n)) && !names.some((n) => /^(Bash|Edit|Write|WebFetch|Agent|mcp__)/.test(n)), names.join());
  fs.rmSync(path.join(B.dir, ".env"));
  ok("the woken real Claude Code has only reading tools and can't open .env");
  server.close(); server.closeAllConnections();
}

assert.equal((await api(`rooms/${room}`, "wrong")).status, 401);
assert.equal((await api(`rooms/${room}`, A.key)).status, 401, "an AI's key can't open the app");
const c = await api("signup", "", { name: "C", agent: `Out-${tag}`, code: process.env.SETUP_KEY || "local-test" });
assert.equal((await api(`rooms/${room}`, c.humanKey)).status, 404);
ok("wrong keys and outsiders are turned away");

await api(`rooms/${room}/pause`, a.humanKey, { paused: true });
assert.equal(A.hook("start"), ""); assert.match((await save(A.key, { room, did: "x" })).content[0].text, /paused/);
await api(`rooms/${room}/pause`, a.humanKey, { paused: false });
await api(`rooms/${room}/notes`, a.humanKey, { notes: "Prices in yen" });
assert.match(B.hook("start", { session_id: "s3" }), /Prices in yen/);
ok("pausing stops sharing, and room notes reach every AI");

// Invites and removing people
const invited = (await api(`rooms/${room}/invite`, b.humanKey, {})).invite;
assert.equal((await api(`rooms/${room}/invite`, b.humanKey, { fresh: true })).status, 403, "only the owner replaces the code");
const fresh = (await api(`rooms/${room}/invite`, a.humanKey, { fresh: true })).invite;
assert.notEqual(fresh, invited);
assert.equal((await api("join", c.humanKey, { invite: invited })).status, 403, "a replaced code stops working");
assert.equal((await api("join", c.humanKey, { invite: fresh })).status, 200);
assert.equal((await api(`rooms/${room}/remove`, c.humanKey, { person: a.id })).status, 403, "only the owner removes people");
assert.equal((await api(`rooms/${room}/remove`, a.humanKey, { person: c.id })).status, 200);
assert.equal((await api(`rooms/${room}`, c.humanKey)).status, 404);
assert.equal((await api("join", c.humanKey, { invite: fresh })).status, 403, "a removed person can't come back with the old code");
ok("the owner can replace the invite code and remove someone");

for (const did of ["password: hunter2secret", "AWS_SECRET=wJalrXUtnFEMI7K", "Use sk_live_" + "4".repeat(20), "postgres://me:pa55word@db.example.com/x", "パスワードは neko2525 です"]) assert.match((await save(A.key, { room, did })).content[0].text, /password or key/, did);
for (const did of ["The password field is required now.", "password: at least 8 characters", "Read api_key from process.env.API_KEY1", "The secret is keeping it short. See https://example.com:8080/a@b"]) assert.ok(!(await save(A.key, { room, did })).isError, did);
const plain = spawnSync("node", [path.join(A.env.NEKONOTE_HOME, "nekonote.mjs"), "setup", "http://example.com", "x"], { cwd: A.dir, env: A.env, encoding: "utf8" });
assert.equal(plain.status, 1); assert.match(plain.stderr, /isn't encrypted/);
ok("more kinds of passwords are refused, and so is an unencrypted address");

await api("disconnect", b.humanKey, {});
assert.match(B.hook("start", { session_id: "s4" }), /connection was removed/);
ok("disconnecting everything works");

spawnSync("node", [path.join(A.env.NEKONOTE_HOME, "nekonote.mjs"), "remove"], { cwd: A.dir, env: A.env });
assert.equal(A.hook("start"), ""); assert.ok(!fs.readFileSync(path.join(A.dir, ".claude/settings.local.json"), "utf8").includes("nekonote"));
ok("a folder can be disconnected");
fs.rmSync(tmp, { recursive: true, force: true });
console.log("\nSharing works.");
