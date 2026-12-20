const { app, BrowserWindow, Menu, ipcMain, screen, shell } = require("electron");
const { join } = require("path");
process.env.UDELER_DIRECT = "1";
if (!app.requestSingleInstanceLock()) app.quit();
else app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows().find(w => w.isVisible());
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
});



const remoteMain = require("@electron/remote/main");
remoteMain.initialize();

const { version: appVersion, vars } = require("./package.json");

// const isDebug = !app.isPackaged;
const isDebug = process.argv.indexOf("--developer") != -1;

if (isDebug) {
    console.log("Debug mode enabled");
    process.env.DEBUG_MODE = true;
    require('electron-reload')(__dirname, {
        electron: join(__dirname, 'node_modules', '.bin', 'electron'),
        hardResetMethod: 'exit'
    });
}

let downloadsSaved = false;

function createWindow() {
    const size = screen.getPrimaryDisplay().workAreaSize
    // Create the browser window.
    let win = new BrowserWindow({
        title: `udemy-downloader-gui | Udemy Course Downloader - v${appVersion}`,
        minWidth: 650,
        minHeight: 550,
        width: 650,
        height: size.height - 150,
        icon: "./app/assets/images/build/icon.png",
        resizable: true,
        maximizable: true,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
            preload: join(__dirname, "preload.js")
        }
    });

    // Only the bundled UI needs Node and the legacy desktop APIs.
    win.webContents.on("will-navigate", event => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("context-menu", (_, { isEditable, editFlags }) => {
        if (!isEditable && !editFlags.canCopy) return;
        const items = isEditable ? [
            { role: "cut", enabled: editFlags.canCut },
            { role: "copy", enabled: editFlags.canCopy },
            { role: "paste", enabled: editFlags.canPaste },
            { type: "separator" },
            { role: "selectAll", enabled: editFlags.canSelectAll }
        ] : [{ role: "copy" }];
        Menu.buildFromTemplate(items).popup({ window: win });
    });
    remoteMain.enable(win.webContents);
    win.loadFile(join(__dirname, "app/index.html"));
    // win.webContents.on("did-finish-load", () => {
    //   // console.log("did-finish-load");
    //   win.setTitle(`Udeler | Udemy Course Downloader - v${appVersion}`);
    // });

    // Open the DevTools.
    if (isDebug) {
        win.openDevTools(); //{ mode: 'detach' });
        win.maximize();
    }

    // win.webContents.on('did-start-loading', (e) => {
    //   saveOnClose(e);
    // });

    win.on("close", event => {
        saveOnClose(event);
    });

    // Emitted when the window is closed.
    win.on("closed", () => {
        // Dereference the window object, usually you would store windows
        // in an array if your app supports multi windows, this is the time
        // when you should delete the corresponding element.
        win = null;
    });

    const template = [
        {
            label: app.name,
            submenu: [
                // { role: "about" },
                // { type: "separator" },
                { role: "quit" }
            ]
        },
        { role: "editMenu" },
        {
            label: "View",
            submenu: [
                // { role: "reload" },
                { role: "forcereload" },
                // {
                //   label: 'Refresh',
                //   click: async () => {
                //     saveOnClose(null);
                //   }
                // },
                { type: "separator" },
                { role: "resetZoom" },
                { role: "zoomin" },
                { role: "zoomout" },
                { type: "separator" },
                { role: "togglefullscreen" }
            ]
        },
        {
            label: 'GitHub Repo',
            submenu: [
                {
                    label: 'This Version',
                    click: () => {
                        shell.openExternal('https://github.com/trntuan/udemy-downloader-gui/releases')
                    }
                },
                { type: "separator" },
                {
                    label: 'Original (Archived)',
                    click: () => {
                        shell.openExternal('https://github.com/FaisalUmair/udemy-downloader-gui/releases')
                    }
                }
            ]
        },
        {
            label: 'Donate',
            click: () => {
                shell.openExternal(urlDonateWithMsg(vars.urlDonate))
            }
        }
    ];

    //if (process.platform === "darwin") {
    // template.unshift({
    //   label: app.name,
    //   submenu: [
    //     { role: "about" },
    //     { type: "separator" },
    //     { role: "services", submenu: [] },
    //     { type: "separator" },
    //     { role: "hide" },
    //     { role: "hideothers" },
    //     { role: "unhide" },
    //     { type: "separator" },
    //     { role: "quit" }
    //   ]
    // });

    // template[1].submenu.push(
    //   { type: "separator" },
    //   {
    //     label: "Speech",
    //     submenu: [{ role: "startspeaking" }, { role: "stopspeaking" }]
    //   }
    // );
    //}
    if (!isDebug) {
        Menu.setApplicationMenu(Menu.buildFromTemplate(template));
    }

    function saveOnClose(event = null) {
        if (!downloadsSaved) {
            downloadsSaved = true;
            if (event != null) { event.preventDefault(); }

            win.webContents.send("saveDownloads");
            console.log("saveOnClose", downloadsSaved)
        }
    }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
// app.on("ready", createWindow);

// app.on("activate", () => {
//   // On macOS it's common to re-create a window in the app when the
//   // dock icon is clicked and there are no other windows open.
//   if (win === null) {
//     createWindow();
//   }
// });

app.whenReady().then(() => {
    const mainPage = require("node:url").pathToFileURL(join(__dirname, "app/index.html")).href;
    require("./app/core/sign-in").installSignIn(require("electron"), mainPage);
    createWindow()

    app.on('activate', () => {
        // On macOS it's common to re-create a window in the app when the
        // dock icon is clicked and there are no other windows open.
        if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
})

// Quit when all windows are closed.
app.on("window-all-closed", () => {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.on("quitApp", function () {
    app.quit();
});


function urlDonateWithMsg(baseUrl) {
    return `${baseUrl}&item_name=${("Udeler is free and without any ads. If you appreciate that, please consider donating to the Developer.").replace(" ", "+")}`
}
