const fs = require("fs");
const path = require("path");
const initSqlJs = require("sql.js");
const databaseCrypto = require("./security/database-crypto");
const { loadOrCreateDatabaseKey } = require("./security/database-key");


let database = null;
let databaseFile = null;
let databaseKey = null;

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getOne(sql, params = []) {
  const statement = database.prepare(sql);

  try {
    statement.bind(params);
    return statement.step() ? statement.getAsObject() : null;
  } finally {
    statement.free();
  }
}

function getAll(sql, params = []) {
  const statement = database.prepare(sql);

  try {
    statement.bind(params);
    const rows = [];

    while (statement.step()) {
      rows.push(statement.getAsObject());
    }

    return rows;
  } finally {
    statement.free();
  }
}

function persistDatabase() {
  if (!database || !databaseKey || !databaseFile) {
    throw new Error("Secure database storage is not initialized.");
  }

  const temporaryFile = `${databaseFile}.tmp`;
  const exportedData = Buffer.from(database.export());

  const encryptedData = databaseCrypto.encryptDatabase(
    exportedData,
    databaseKey
  );

  fs.writeFileSync(temporaryFile, encryptedData);

  try {
    fs.renameSync(temporaryFile, databaseFile);
  } catch (error) {
    if (error.code === "EEXIST" || error.code === "EPERM") {
      fs.copyFileSync(temporaryFile, databaseFile);
      fs.unlinkSync(temporaryFile);
    } else {
      throw error;
    }
  }
}

function runTransaction(callback) {
  database.run("BEGIN TRANSACTION");

  try {
    const result = callback();

    database.run("COMMIT");
    persistDatabase();

    return result;
  } catch (error) {
    try {
      database.run("ROLLBACK");
    } catch {
      // Preserve the original error.
    }

    throw error;
  }
}

async function initializeDatabase(userDataPath, safeStorage) {
  if (database) {
    return databaseFile;
  }

  const SQL = await initSqlJs({
    locateFile: (file) =>
      path.join(path.dirname(require.resolve("sql.js")), file)
  });

  fs.mkdirSync(userDataPath, { recursive: true });

  databaseFile = path.join(userDataPath, "sgv-pos.sqlite");

  databaseKey = await loadOrCreateDatabaseKey(
    userDataPath,
    databaseFile,
    safeStorage,
    databaseCrypto.isEncryptedDatabase
  );

  if (fs.existsSync(databaseFile)) {
    const storedData = fs.readFileSync(databaseFile);
    const sqliteHeader = Buffer.from("SQLite format 3\u0000", "utf8");

    let plaintextData;

    if (databaseCrypto.isEncryptedDatabase(storedData)) {
      plaintextData = databaseCrypto.decryptDatabase(
        storedData,
        databaseKey
      );
    } else if (
      storedData.length >= sqliteHeader.length &&
      storedData.subarray(0, sqliteHeader.length).equals(sqliteHeader)
    ) {
      // One-time migration of the existing plaintext SQLite database.
      plaintextData = storedData;
      console.log("Existing SGV database found. Secure migration starting.");
    } else {
      throw new Error(
        "Database file format is unknown. Existing data was not replaced."
      );
    }

    if (
      plaintextData.length < sqliteHeader.length ||
      !plaintextData.subarray(0, sqliteHeader.length).equals(sqliteHeader)
    ) {
      throw new Error("Database integrity check failed.");
    }

    database = new SQL.Database(new Uint8Array(plaintextData));
  } else {
    database = new SQL.Database();
  }
  database.run("PRAGMA foreign_keys = ON");

  database.run(`
    CREATE TABLE IF NOT EXISTS app_state (
      state_key TEXT PRIMARY KEY,
      state_value TEXT NOT NULL
    )
  `);

  database.run(`
    INSERT OR IGNORE INTO app_state (state_key, state_value)
    VALUES ('next_order_number', '1')
  `);

  database.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      sales_date TEXT NOT NULL,
      order_type TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'CASH',
      item_count INTEGER NOT NULL,
      subtotal INTEGER NOT NULL,
      tax INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_PRINT'
    )
  `);

  database.run(`
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      menu_item_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      line_total INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id)
        ON DELETE CASCADE
    )
  `);

  database.run(`
    CREATE TABLE IF NOT EXISTS daily_sales (
      sales_date TEXT PRIMARY KEY,
      order_count INTEGER NOT NULL DEFAULT 0,
      item_count INTEGER NOT NULL DEFAULT 0,
      subtotal INTEGER NOT NULL DEFAULT 0,
      tax INTEGER NOT NULL DEFAULT 0,
      total INTEGER NOT NULL DEFAULT 0
    )
  `);

  database.run(`
    CREATE TABLE IF NOT EXISTS daily_item_sales (
      sales_date TEXT NOT NULL,
      menu_item_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      gross_total INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (sales_date, menu_item_id)
    )
  `);

  database.run(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL CHECK(price >= 0),
      available INTEGER NOT NULL DEFAULT 1,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  persistDatabase();
  cleanupExpiredOrders();

  return databaseFile;
}

function getNextOrderNumber() {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  const row = getOne(
    "SELECT state_value FROM app_state WHERE state_key = ?",
    ["next_order_number"]
  );

  const nextNumber = Number(row?.state_value || 1);

  if (!Number.isSafeInteger(nextNumber) || nextNumber < 1) {
    throw new Error("Invalid order number sequence.");
  }

  return `#${String(nextNumber).padStart(3, "0")}`;
}
function reserveNextOrderNumber() {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  return runTransaction(() => {
    const row = getOne(
      "SELECT state_value FROM app_state WHERE state_key = ?",
      ["next_order_number"]
    );

    const nextNumber = Number(row?.state_value || 1);

    if (!Number.isSafeInteger(nextNumber) || nextNumber < 1) {
      throw new Error("Invalid order number sequence.");
    }

    database.run(
      "UPDATE app_state SET state_value = ? WHERE state_key = ?",
      [String(nextNumber + 1), "next_order_number"]
    );

    return `#${String(nextNumber).padStart(3, "0")}`;
  });
}

function validateOrder(order) {
  if (!order || typeof order !== "object") {
    throw new Error("Invalid order data.");
  }

  if (
    typeof order.orderNumber !== "string" ||
    !/^#[A-Za-z0-9-]{1,20}$/.test(order.orderNumber)
  ) {
    throw new Error("Invalid order number.");
  }

  if (!["Dine-in", "Takeaway"].includes(order.orderType)) {
    throw new Error("Invalid order type.");
  }

  if (!Array.isArray(order.items) || order.items.length === 0) {
    throw new Error("The order must contain at least one item.");
  }

  if (order.items.length > 200) {
    throw new Error("The order contains too many items.");
  }

  let totalQuantity = 0;
  let subtotal = 0;

  const items = order.items.map((item) => {
    const id = Number(item.id);
    const price = Number(item.price);
    const quantity = Number(item.quantity);
    const name = String(item.name || "").trim();
    const category = String(item.category || "").trim();

    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      !Number.isSafeInteger(price) ||
      price < 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      !name ||
      name.length > 150 ||
      !category ||
      category.length > 100
    ) {
      throw new Error("An order item contains invalid data.");
    }

    const lineTotal = price * quantity;

    if (!Number.isSafeInteger(lineTotal)) {
      throw new Error("Order item amount is too large.");
    }

    totalQuantity += quantity;
    subtotal += lineTotal;

    return {
      id,
      name,
      category,
      price,
      quantity,
      lineTotal
    };
  });

  if (
    !Number.isSafeInteger(totalQuantity) ||
    !Number.isSafeInteger(subtotal)
  ) {
    throw new Error("Order total is too large.");
  }

  return {
    orderNumber: order.orderNumber,
    orderType: order.orderType,
    items,
    totalQuantity,
    subtotal,
    tax: 0,
    total: subtotal
  };
}

function savePendingOrder(order) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  const validated = validateOrder(order);

  const existing = getOne(
    "SELECT id, status FROM orders WHERE order_number = ?",
    [validated.orderNumber]
  );

  if (existing) {
    if (existing.status !== "PENDING_PRINT") {
      throw new Error("This order number has already been completed.");
    }

    return {
      id: existing.id,
      status: existing.status,
      alreadyExists: true
    };
  }

  const sequence = getOne(
    "SELECT state_value FROM app_state WHERE state_key = ?",
    ["next_order_number"]
  );

  const expectedNumber = Number(sequence?.state_value || 1);
  const expectedOrderNumber =
    `#${String(expectedNumber).padStart(3, "0")}`;

  if (validated.orderNumber !== expectedOrderNumber) {
    throw new Error(`Next available order number is ${expectedOrderNumber}.`);
  }

  const createdAt = new Date();
  const timestamp = createdAt.toISOString();
  const salesDate = getLocalDateKey(createdAt);

  return runTransaction(() => {
    database.run(
      `INSERT INTO orders (
        order_number,
        created_at,
        sales_date,
        order_type,
        payment_method,
        item_count,
        subtotal,
        tax,
        total,
        status
      ) VALUES (?, ?, ?, ?, 'CASH', ?, ?, 0, ?, 'PENDING_PRINT')`,
      [
        validated.orderNumber,
        timestamp,
        salesDate,
        validated.orderType,
        validated.totalQuantity,
        validated.subtotal,
        validated.total
      ]
    );

    const inserted = getOne("SELECT last_insert_rowid() AS id");

    for (const item of validated.items) {
      database.run(
        `INSERT INTO order_items (
          order_id,
          menu_item_id,
          item_name,
          category,
          unit_price,
          quantity,
          line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          inserted.id,
          item.id,
          item.name,
          item.category,
          item.price,
          item.quantity,
          item.lineTotal
        ]
      );
    }

    database.run(
      "UPDATE app_state SET state_value = ? WHERE state_key = ?",
      [String(expectedNumber + 1), "next_order_number"]
    );

    return {
      id: inserted.id,
      status: "PENDING_PRINT",
      alreadyExists: false
    };
  });
}

function completeOrder(orderNumber) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  return runTransaction(() => {
    const order = getOne(
      "SELECT * FROM orders WHERE order_number = ?",
      [orderNumber]
    );

    if (!order) {
      throw new Error("Order not found.");
    }

    if (order.status === "COMPLETED") {
      return { success: true, alreadyCompleted: true };
    }

    if (order.status !== "PENDING_PRINT") {
      throw new Error("Order cannot be completed.");
    }

    const items = getAll(
      "SELECT * FROM order_items WHERE order_id = ?",
      [order.id]
    );

    database.run(
      "UPDATE orders SET status = 'COMPLETED' WHERE id = ?",
      [order.id]
    );

    database.run(
      `INSERT INTO daily_sales (
        sales_date, order_count, item_count, subtotal, tax, total
      ) VALUES (?, 1, ?, ?, ?, ?)
      ON CONFLICT(sales_date) DO UPDATE SET
        order_count = order_count + 1,
        item_count = item_count + excluded.item_count,
        subtotal = subtotal + excluded.subtotal,
        tax = tax + excluded.tax,
        total = total + excluded.total`,
      [
        order.sales_date,
        order.item_count,
        order.subtotal,
        order.tax,
        order.total
      ]
    );

    for (const item of items) {
      database.run(
        `INSERT INTO daily_item_sales (
          sales_date,
          menu_item_id,
          item_name,
          category,
          quantity,
          gross_total
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(sales_date, menu_item_id) DO UPDATE SET
          item_name = excluded.item_name,
          category = excluded.category,
          quantity = quantity + excluded.quantity,
          gross_total = gross_total + excluded.gross_total`,
        [
          order.sales_date,
          item.menu_item_id,
          item.item_name,
          item.category,
          item.quantity,
          item.line_total
        ]
      );
    }

    return { success: true, alreadyCompleted: false };
  });
}

function cleanupExpiredOrders() {
  if (!database) return 0;

  const cutoff = new Date(
    Date.now() - 48 * 60 * 60 * 1000
  ).toISOString();

  return runTransaction(() => {
    database.run(
      `DELETE FROM order_items
       WHERE order_id IN (
         SELECT id FROM orders WHERE created_at < ?
       )`,
      [cutoff]
    );

    const deletedItems = database.getRowsModified();

    database.run(
      "DELETE FROM orders WHERE created_at < ?",
      [cutoff]
    );

    const deletedOrders = database.getRowsModified();

    return deletedOrders + deletedItems;
  });
}

function getRecentOrders(limit = 100) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  cleanupExpiredOrders();

  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);

  return getAll(
    `SELECT * FROM orders
     ORDER BY id DESC
     LIMIT ${safeLimit}`
  );
}

function getOrderDetails(orderNumber) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  cleanupExpiredOrders();

  const order = getOne(
    "SELECT * FROM orders WHERE order_number = ?",
    [orderNumber]
  );

  if (!order) return null;

  order.items = getAll(
    "SELECT * FROM order_items WHERE order_id = ?",
    [order.id]
  );

  return order;
}

function getDailyReport(fromDate, toDate) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  const from = String(fromDate || getLocalDateKey());
  const to = String(toDate || from);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to
  ) {
    throw new Error("Invalid report date range.");
  }

  return {
    summary: getAll(
      `SELECT * FROM daily_sales
       WHERE sales_date BETWEEN ? AND ?
       ORDER BY sales_date DESC`,
      [from, to]
    ),
    items: getAll(
      `SELECT
        menu_item_id,
        item_name,
        category,
        SUM(quantity) AS quantity,
        SUM(gross_total) AS gross_total
       FROM daily_item_sales
       WHERE sales_date BETWEEN ? AND ?
       GROUP BY menu_item_id, item_name, category
       ORDER BY quantity DESC`,
      [from, to]
    )
  };
}

function validateMenuItem(item) {
  if (!item || typeof item !== "object") {
    throw new Error("Invalid menu item.");
  }

  const id = item.id == null ? null : Number(item.id);
  const name = String(item.name || "").trim();
  const category = String(item.category || "").trim();
  const price = Number(item.price);

  if (
    (id !== null && (!Number.isSafeInteger(id) || id < 1)) ||
    !name ||
    name.length > 150 ||
    !category ||
    category.length > 100 ||
    !Number.isSafeInteger(price) ||
    price < 0
  ) {
    throw new Error("Menu item contains invalid information.");
  }

  return {
    id,
    name,
    category,
    price,
    available: item.available === false || item.available === 0 ? 0 : 1
  };
}

function initializeMenu(seedItems = []) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  if (!Array.isArray(seedItems) || seedItems.length > 500) {
    throw new Error("Invalid initial menu data.");
  }

  const seeded = getOne(
    "SELECT state_value FROM app_state WHERE state_key = ?",
    ["menu_seeded_v1"]
  );

  if (seeded) {
    return {
      seeded: false,
      count: Number(getOne(
        "SELECT COUNT(*) AS count FROM menu_items WHERE active = 1"
      ).count)
    };
  }

  const validatedItems = seedItems.map(validateMenuItem);
  const timestamp = new Date().toISOString();

  runTransaction(() => {
    for (const item of validatedItems) {
      database.run(
        `INSERT OR IGNORE INTO menu_items (
          id, name, category, price, available, active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          item.id,
          item.name,
          item.category,
          item.price,
          item.available,
          timestamp,
          timestamp
        ]
      );
    }

    database.run(
      `INSERT OR REPLACE INTO app_state (state_key, state_value)
       VALUES ('menu_seeded_v1', '1')`
    );
  });

  return {
    seeded: true,
    count: validatedItems.length
  };
}

function getMenuItems(includeInactive = false) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  const rows = includeInactive
    ? getAll("SELECT * FROM menu_items ORDER BY category, name")
    : getAll(
        "SELECT * FROM menu_items WHERE active = 1 ORDER BY id"
      );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category,
    price: row.price,
    available: row.available === 1,
    active: row.active === 1
  }));
}

function getMenuCategories() {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  return getAll(
    `SELECT DISTINCT category
     FROM menu_items
     WHERE active = 1
     ORDER BY category`
  ).map((row) => row.category);
}

function saveMenuItem(input) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  const item = validateMenuItem(input);
  const timestamp = new Date().toISOString();

  return runTransaction(() => {
    if (item.id !== null) {
      database.run(
        `UPDATE menu_items
         SET name = ?, category = ?, price = ?, available = ?, updated_at = ?
         WHERE id = ? AND active = 1`,
        [
          item.name,
          item.category,
          item.price,
          item.available,
          timestamp,
          item.id
        ]
      );

      if (database.getRowsModified() === 0) {
        throw new Error("Menu item not found or has been deleted.");
      }

      return getOne(
        "SELECT * FROM menu_items WHERE id = ?",
        [item.id]
      );
    }

    database.run(
      `INSERT INTO menu_items (
        name, category, price, available, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 1, ?, ?)`,
      [
        item.name,
        item.category,
        item.price,
        item.available,
        timestamp,
        timestamp
      ]
    );

    const inserted = getOne("SELECT last_insert_rowid() AS id");

    return getOne(
      "SELECT * FROM menu_items WHERE id = ?",
      [inserted.id]
    );
  });
}

function setMenuAvailability(id, available) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  const itemId = Number(id);

  if (!Number.isSafeInteger(itemId) || itemId < 1) {
    throw new Error("Invalid menu item ID.");
  }

  return runTransaction(() => {
    database.run(
      `UPDATE menu_items
       SET available = ?, updated_at = ?
       WHERE id = ? AND active = 1`,
      [available ? 1 : 0, new Date().toISOString(), itemId]
    );

    if (database.getRowsModified() === 0) {
      throw new Error("Menu item not found.");
    }

    return true;
  });
}

function setMenuActive(id, active) {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  const itemId = Number(id);

  if (!Number.isSafeInteger(itemId) || itemId < 1) {
    throw new Error("Invalid menu item ID.");
  }

  return runTransaction(() => {
    database.run(
      `UPDATE menu_items
       SET active = ?, available = CASE WHEN ? = 1 THEN available ELSE 0 END,
           updated_at = ?
       WHERE id = ?`,
      [active ? 1 : 0, active ? 1 : 0, new Date().toISOString(), itemId]
    );

    if (database.getRowsModified() === 0) {
      throw new Error("Menu item not found.");
    }

    return true;
  });
}
function getDatabasePath() {
  return databaseFile;
}

module.exports = {
  initializeDatabase,
  initializeMenu,
  getMenuItems,
  getMenuCategories,
  saveMenuItem,
  setMenuAvailability,
  setMenuActive,
  getNextOrderNumber,
  reserveNextOrderNumber,
  savePendingOrder,
  completeOrder,
  cleanupExpiredOrders,
  getRecentOrders,
  getOrderDetails,
  getDailyReport,
  getDatabasePath
};


