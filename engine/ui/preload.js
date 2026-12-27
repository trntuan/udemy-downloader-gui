const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("udeler", { call: (...args) => ipcRenderer.invoke("queue", ...args) });
