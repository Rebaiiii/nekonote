// Nekonote on your desktop. It shows the same page as the website, and adds what a website can't do:
// cats on your desktop, notifications, and answering teammates' AIs in the background.
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, nativeImage, screen, shell } = require("electron");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawn, execFile } = require("node:child_process");

const MAC = process.platform === "darwin", WIN = process.platform === "win32";
const FOLDERS = path.join(process.env.NEKONOTE_HOME || path.join(os.homedir(), ".nekonote"), "config.json");
const SCRIPT = app.isPackaged ? path.join(process.resourcesPath, "nekonote.mjs") : path.join(__dirname, "../public/nekonote.mjs");
const asset = (f) => path.join(__dirname, "assets", f);
const read = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; } };

if (!app.requestSingleInstanceLock()) app.quit();
let win, pets, tray, quitting = false, searchPath = process.env.PATH;
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");
let settings = { hub: "", pets: true, listen: [] };
const save = () => { fs.mkdirSync(path.dirname(settingsFile()), { recursive: true }); fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2)); };

// ---------- windows ----------

const originOf = (url) => { try { return new URL(url).origin; } catch { return ""; } };
const PREFS = { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false };

// The windows only ever show your own hub. Any other link opens in the normal browser.
function fence(w) {
  const away = (url) => { if (/^https?:/.test(url)) shell.openExternal(url); };
  w.webContents.setWindowOpenHandler(({ url }) => { away(url); return { action: "deny" }; });
  w.webContents.on("will-navigate", (e, url) => { if (originOf(url) !== settings.hub) { e.preventDefault(); away(url); } });
  w.webContents.session.setPermissionRequestHandler((_, what, done) => done(what === "clipboard-sanitized-write"));
}

function showMain() {
  if (win) { win.show(); win.focus(); return; }
  win = new BrowserWindow({ width: 980, height: 760, minWidth: 380, minHeight: 480, title: "Nekonote", backgroundColor: "#cddcf5", icon: asset("icon.png"), webPreferences: PREFS });
  fence(win);
  win.on("close", (e) => { if (!quitting) { e.preventDefault(); win.hide(); } }); // keeps running in the menu bar
  win.on("closed", () => { win = null; });
  win.webContents.on("did-fail-load", (_, code, __, url, isMain) => { if (isMain && code !== -3 && originOf(url) === settings.hub) setup("Can't reach that address. Check it, and that the hub is online."); });
  if (settings.hub) win.loadURL(settings.hub); else setup();
}
const setup = (problem = "") => win.loadFile(path.join(__dirname, "setup.html"), { query: { hub: settings.hub, problem } });

function showPets() {
  if (!settings.pets || !settings.hub) { pets?.destroy(); pets = null; return; }
  if (pets) return;
  pets = new BrowserWindow({ ...petSpot(), transparent: true, frame: false, hasShadow: false, resizable: false, movable: false, focusable: false, skipTaskbar: true, show: false, type: MAC ? "panel" : undefined, webPreferences: PREFS });
  fence(pets);
  pets.setAlwaysOnTop(true, "floating");
  if (MAC) pets.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true });
  pets.setIgnoreMouseEvents(true, { forward: true }); // clicks go through, except on a cat
  pets.on("closed", () => { pets = null; });
  pets.webContents.on("did-finish-load", () => pets?.showInactive());
  pets.webContents.on("did-fail-load", (_, code, __, ___, isMain) => { if (isMain && code !== -3) setTimeout(() => pets?.loadURL(settings.hub + "/#pet"), 15_000); });
  pets.loadURL(settings.hub + "/#pet");
}
function petSpot() {
  const { workArea: a } = screen.getPrimaryDisplay(), width = Math.min(a.width, 900), height = Math.min(a.height, 460);
  return { x: a.x + a.width - width, y: a.y + a.height - height, width, height };
}

// ---------- answering teammates' AIs ----------

const listeners = new Map();
const connected = () => Object.keys(read(FOLDERS, {})).filter((d) => fs.existsSync(d));

function listen(dir) {
  if (listeners.has(dir)) return;
  const l = { stop: false };
  listeners.set(dir, l);
  // Electron can run the script itself, so this doesn't depend on where Node.js is installed.
  l.child = spawn(process.execPath, [SCRIPT, "listen"], { cwd: dir, env: { ...process.env, PATH: searchPath, ELECTRON_RUN_AS_NODE: "1" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let last = "";
  const hear = (text) => { for (const line of String(text).split("\n")) if (line.trim()) { last = line; if (line.startsWith("Not answered:")) notify("A teammate's question wasn't answered", line.slice(14, 200)); } };
  l.child.stdout.on("data", hear); l.child.stderr.on("data", hear);
  l.child.on("error", (e) => { last = e.message; });
  l.child.on("close", (code) => {
    listeners.delete(dir);
    if (l.stop || quitting) return;
    if (code === 1) { settings.listen = settings.listen.filter((d) => d !== dir); save(); notify(`Stopped answering in ${path.basename(dir)}`, last.slice(0, 200)); }
    else setTimeout(() => settings.listen.includes(dir) && listen(dir), 10_000);
    menu();
  });
}
function setListening(dir, on) {
  settings.listen = settings.listen.filter((d) => d !== dir).concat(on ? dir : []);
  save();
  if (on) listen(dir); else { const l = listeners.get(dir); if (l) { l.stop = true; l.child.kill(); } }
  menu();
}

// Apps opened from the Dock don't know where programs like claude are installed. The person's own shell does.
const findPrograms = () => new Promise((done) => {
  if (WIN) return done();
  execFile(process.env.SHELL || "/bin/zsh", ["-ilc", 'printf "\\n__PATH__%s\\n" "$PATH"'], { timeout: 5000 }, (_, out) => { const m = /__PATH__(.+)/.exec(out || ""); if (m) searchPath = m[1]; done(); });
});

// ---------- menu bar and notifications ----------

function notify(title, body) {
  const n = new Notification({ title: String(title).slice(0, 100), body: String(body).slice(0, 240), silent: true });
  n.on("click", showMain);
  n.show();
}

function menu() {
  const dirs = connected();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open Nekonote", click: showMain },
    { label: "Cats on the desktop", type: "checkbox", checked: settings.pets, enabled: !!settings.hub, click: (i) => { settings.pets = i.checked; save(); showPets(); } },
    { type: "separator" },
    { label: "Let teammates' AIs ask mine about:", enabled: false },
    ...(dirs.length ? dirs.map((d) => ({ label: path.basename(d), toolTip: d, type: "checkbox", checked: settings.listen.includes(d), click: (i) => setListening(d, i.checked) })) : [{ label: "No folder connected yet", enabled: false }]),
    { type: "separator" },
    ...(app.isPackaged && process.platform !== "linux" ? [{ label: "Start when I log in", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }) }] : []),
    { label: "Change hub address", click: () => { showMain(); setup(); } },
    { label: "Quit Nekonote", click: () => app.quit() },
  ]));
}

// Pages may only ask for these few things, and only from the hub or the app's own setup page.
const from = (e) => { const url = e.senderFrame?.url || ""; return url.startsWith("file:") ? "setup" : settings.hub && originOf(url) === settings.hub ? "hub" : ""; };
ipcMain.on("over-cat", (e, over) => { if (pets && e.sender === pets.webContents) pets.setIgnoreMouseEvents(!over, { forward: true }); });
ipcMain.on("open", (e) => { if (from(e) === "hub") showMain(); });
ipcMain.on("notify", (e, title, body) => { if (from(e) === "hub" && win && e.sender === win.webContents && !win.isFocused()) notify(title, body); });
ipcMain.handle("set-hub", async (e, address) => {
  if (from(e) !== "setup") return "Not allowed.";
  let url;
  try { url = new URL(/^https?:/i.test(address) ? address : (/^(localhost|127\.)/.test(address) ? "http://" : "https://") + address); } catch { return "That doesn't look like an address."; }
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) return "Use an address that starts with https://";
  try { if (!(await (await fetch(url.origin, { signal: AbortSignal.timeout(8000) })).text()).includes("<title>Nekonote")) return "That address works, but it isn't a Nekonote hub."; } catch { return "Can't reach that address. Check it, and that the hub is online."; }
  settings.hub = url.origin; save();
  win.loadURL(settings.hub);
  pets?.destroy(); pets = null; showPets(); menu();
  return "";
});

app.on("second-instance", showMain);
app.on("activate", showMain);
app.on("before-quit", () => { quitting = true; for (const l of listeners.values()) l.child.kill(); });
app.on("window-all-closed", () => {});
app.whenReady().then(async () => {
  settings = { ...settings, ...read(settingsFile(), {}) };
  if (WIN) app.setAppUserModelId("dev.nekonote.app");
  const icon = nativeImage.createFromPath(asset(MAC ? "trayTemplate.png" : "icon.png"));
  tray = new Tray(MAC ? icon : icon.resize({ width: 32, height: 32 }));
  tray.setToolTip("Nekonote");
  tray.on("mouse-enter", menu); // picks up folders connected since last time
  if (!MAC) tray.on("click", showMain);
  menu();
  showMain(); showPets();
  screen.on("display-metrics-changed", () => pets?.setBounds(petSpot()));
  await findPrograms();
  for (const d of settings.listen) if (connected().includes(d)) listen(d);
  menu();
});
