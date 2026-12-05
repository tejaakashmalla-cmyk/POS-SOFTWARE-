const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  safeStorage
} = require("electron");

const path = require("path");
app.setPath(
  "userData",
  path.join(app.getPath("appData"), "sgv-restaurant-pos")
);
const database = require("./database");

const { createActivationManager } = require("./security/activation-manager");
const activation = createActivationManager(app, safeStorage);

let mainWindow = null;
let databaseReady = false;

async function initializePOSDatabase() {
  if (databaseReady) {
    return database.getDatabasePath
      ? database.getDatabasePath()
      : null;
  }

  const databasePath = await database.initializeDatabase(app.getPath("userData"), safeStorage);

  databaseReady = true;
  console.log("SGV database ready:", databasePath);

  return databasePath;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: "SGV Restaurant POS",
    backgroundColor: "#0f172a",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(
    path.join(__dirname, "dist", "renderer", "index.html")
  );

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}


function verifyRenderer(event, allowUnactivated = false) {
  if (
    !mainWindow ||
    mainWindow.isDestroyed() ||
    event.sender !== mainWindow.webContents
  ) {
    throw new Error("Unauthorized or unavailable POS window.");
  }

  if (
    !allowUnactivated &&
    (!activation.isActivated() || !databaseReady)
  ) {
    throw new Error("SGV POS is locked. Activation is required.");
  }
}

/* Activation-only IPC: these are available before database startup. */

ipcMain.handle("sgv:activation:status", async (event) => {
  verifyRenderer(event, true);
  return activation.getStatus();
});

ipcMain.handle("sgv:activation:activate", async (event, token) => {
  verifyRenderer(event, true);

  const result = await activation.activate(token);

  if (!result.success) {
    return result;
  }

  try {
    await initializePOSDatabase();

    return {
      success: true,
      license: result.license
    };
  } catch (error) {
    console.error("Database initialization after activation failed:", error);

    dialog.showErrorBox(
      "SGV POS Database Error",
      "The license was accepted, but the restaurant database could not be opened.\n\n" +
        (error instanceof Error ? error.message : String(error))
    );

    app.quit();

    return {
      success: false,
      message: "The restaurant database could not be initialized."
    };
  }
});

/* Existing POS IPC handlers: all require activation and a ready database. */

ipcMain.handle("sgv:print-bill", async (event) => {
  verifyRenderer(event);

  const printWindow = mainWindow;

  return new Promise((resolve) => {
    printWindow.webContents.print(
      {
        silent: true,
        printBackground: true
      },
      (success, failureReason) => {
        resolve({
          success,
          error: success ? null : failureReason || "Printing failed."
        });
      }
    );
  });
});

ipcMain.handle("sgv:db:get-next-order-number", (event) => {
  verifyRenderer(event);
  return database.getNextOrderNumber();
});

ipcMain.handle("sgv:db:save-pending-order", (event, order) => {
  verifyRenderer(event);
  return database.savePendingOrder(order);
});

ipcMain.handle("sgv:db:complete-order", (event, orderNumber) => {
  verifyRenderer(event);
  return database.completeOrder(orderNumber);
});

ipcMain.handle("sgv:db:get-recent-orders", (event, limit) => {
  verifyRenderer(event);
  return database.getRecentOrders(limit);
});

ipcMain.handle("sgv:db:get-order-details", (event, orderNumber) => {
  verifyRenderer(event);
  return database.getOrderDetails(orderNumber);
});

ipcMain.handle("sgv:db:get-daily-report", (event, fromDate, toDate) => {
  verifyRenderer(event);
  return database.getDailyReport(fromDate, toDate);
});

ipcMain.handle("sgv:db:initialize-menu", (event, items) => {
  verifyRenderer(event);
  return database.initializeMenu(items);
});

ipcMain.handle("sgv:db:get-menu-items", (event, includeInactive) => {
  verifyRenderer(event);
  return database.getMenuItems(includeInactive === true);
});

ipcMain.handle("sgv:db:get-menu-categories", (event) => {
  verifyRenderer(event);
  return database.getMenuCategories();
});

ipcMain.handle("sgv:db:save-menu-item", (event, item) => {
  verifyRenderer(event);
  return database.saveMenuItem(item);
});

ipcMain.handle("sgv:db:set-menu-availability", (event, id, available) => {
  verifyRenderer(event);
  return database.setMenuAvailability(id, available);
});

ipcMain.handle("sgv:db:set-menu-active", (event, id, active) => {
  verifyRenderer(event);
  return database.setMenuActive(id, active);
});

app.whenReady().then(async () => {
  try {
    const status = await activation.getStatus();

    console.log(
      status.activated
        ? "SGV activation verified."
        : "SGV activation required."
    );

    if (status.activated) {
      await initializePOSDatabase();
    }

    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  } catch (error) {
    console.error("SGV startup failed:", error);

    dialog.showErrorBox(
      "SGV POS Startup Error",
      "SGV POS could not complete secure startup.\n\n" +
        (error instanceof Error ? error.message : String(error))
    );

    app.quit();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});