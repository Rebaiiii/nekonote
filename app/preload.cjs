const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("nekonoteApp", {
  overCat: (over) => ipcRenderer.send("over-cat", !!over),
  open: () => ipcRenderer.send("open"),
  notify: (title, body) => ipcRenderer.send("notify", String(title), String(body)),
  setHub: (address) => ipcRenderer.invoke("set-hub", String(address)),
});
