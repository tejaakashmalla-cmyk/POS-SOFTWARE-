const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sgvPOS", {
  getActivationStatus: () =>
    ipcRenderer.invoke("sgv:activation:status"),

  activateLicense: (token) =>
    ipcRenderer.invoke("sgv:activation:activate", token),

  printBill: () => ipcRenderer.invoke("sgv:print-bill"),

  database: {
    getNextOrderNumber: () =>
      ipcRenderer.invoke("sgv:db:get-next-order-number"),

    savePendingOrder: (order) =>
      ipcRenderer.invoke("sgv:db:save-pending-order", order),

    completeOrder: (orderNumber) =>
      ipcRenderer.invoke("sgv:db:complete-order", orderNumber),

    getRecentOrders: (limit) =>
      ipcRenderer.invoke("sgv:db:get-recent-orders", limit),

    getOrderDetails: (orderNumber) =>
      ipcRenderer.invoke("sgv:db:get-order-details", orderNumber),

    getDailyReport: (fromDate, toDate) =>
      ipcRenderer.invoke("sgv:db:get-daily-report", fromDate, toDate),

    initializeMenu: (items) =>
      ipcRenderer.invoke("sgv:db:initialize-menu", items),

    getMenuItems: (includeInactive = false) =>
      ipcRenderer.invoke("sgv:db:get-menu-items", includeInactive),

    getMenuCategories: () =>
      ipcRenderer.invoke("sgv:db:get-menu-categories"),

    saveMenuItem: (item) =>
      ipcRenderer.invoke("sgv:db:save-menu-item", item),

    setMenuAvailability: (id, available) =>
      ipcRenderer.invoke("sgv:db:set-menu-availability", id, available),

    setMenuActive: (id, active) =>
      ipcRenderer.invoke("sgv:db:set-menu-active", id, active)
  }
});
