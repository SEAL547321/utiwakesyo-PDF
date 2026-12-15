import { app, BrowserWindow, dialog, ipcMain } from "electron";
import pkg from "electron-updater";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { autoUpdater } = pkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDev = !app.isPackaged;
let mainWindow = null;

function setupAutoUpdater() {
  if (isDev) {
    return;
  }

  autoUpdater.on("error", (err) => {
    console.error("Update error:", err);
  });

  autoUpdater.on("update-downloaded", async (info) => {
    if (!mainWindow) return;

    const result = await dialog.showMessageBox(mainWindow, {
      type: "info",
      title: "アップデートの準備完了",
      message: `新しいバージョン（v${info.version}）がダウンロードされました。`,
      detail: "今すぐ再起動してアップデートを適用しますか？",
      buttons: ["今すぐ再起動", "あとで"],
      defaultId: 0,
      cancelId: 1
    });

    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  });

  autoUpdater.checkForUpdatesAndNotify();
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 850,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // 別ウィンドウ（PDF表示やポップアップ）を許可する
  win.webContents.setWindowOpenHandler(() => {
    return { action: "allow" };
  });

  mainWindow = win;

  if (isDev) {
    win.loadURL("http://localhost:5173");
  } else {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  }
}

ipcMain.handle("check-for-updates", async () => {
  if (isDev) {
    return { status: "dev-skipped" };
  }
  const result = await autoUpdater.checkForUpdates();
  return {
    status: "checked",
    version: result?.updateInfo?.version ?? null
  };
});

// 印刷ダイアログを開くためのIPC
ipcMain.handle("print-current-page", async () => {
  if (!mainWindow) return { ok: false };
  return new Promise((resolve) => {
    mainWindow.webContents.print(
      { silent: false, printBackground: true },
      (success, failureReason) => {
        resolve({ ok: success, reason: failureReason || "" });
      }
    );
  });
});

app.whenReady().then(() => {
  createWindow();
  setupAutoUpdater();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
