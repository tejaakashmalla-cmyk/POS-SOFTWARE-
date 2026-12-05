import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import "./styles.css";
import { menuItems as initialMenuItems, type MenuItem } from "./data/menu";
import OrderHistory from "./components/OrderHistory";
import SalesReports from "./components/SalesReports";
import MenuManagement from "./components/MenuManagement";

type POSMenuItem = MenuItem & {
  available: boolean;
  active: boolean;
};

type CartItem = MenuItem & {
  quantity: number;
};

type BillSnapshot = {
  orderId: string;
  orderType: "Dine-in" | "Takeaway";
  date: string;
  items: CartItem[];
  subtotal: number;
  totalQuantity: number;
};

function App() {
  const [category, setCategory] = useState("All");
  const [managedMenuItems, setManagedMenuItems] = useState<POSMenuItem[]>([]);
  const [menuCategories, setMenuCategories] = useState<string[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [orderType, setOrderType] = useState<"Dine-in" | "Takeaway">("Dine-in");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderNumber, setOrderNumber] = useState(1);
  const [billToPrint, setBillToPrint] = useState<BillSnapshot | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [showMenuManagement, setShowMenuManagement] = useState(false);
  const [showWebsiteAdmin, setShowWebsiteAdmin] = useState(false);

  const orderId = `#${String(orderNumber).padStart(3, "0")}`;
  useEffect(() => {
    let active = true;

    const loadMenu = async () => {
      try {
        // Import the original 84 menu items only once.
        await window.sgvPOS.database.initializeMenu(initialMenuItems);

        const [items, savedCategories] = await Promise.all([
          window.sgvPOS.database.getMenuItems(),
          window.sgvPOS.database.getMenuCategories()
        ]);

        if (!active) return;

        setManagedMenuItems(items);
        setMenuCategories(savedCategories);
      } catch (error) {
        console.error("Unable to load saved menu:", error);

        if (active) {
          window.alert(
            "The restaurant menu could not be loaded from the local database. Please restart SGV POS."
          );
        }
      } finally {
        if (active) setMenuLoading(false);
      }
    };

    void loadMenu();

    return () => {
      active = false;
    };
  }, []);

  const filteredItems = managedMenuItems.filter(
    (item) =>
      item.active &&
      item.available &&
      (category === "All" || item.category === category)
  );

  const addToCart = (item: MenuItem) => {
    if (isPrinting) return;

    setCart((current) => {
      const existing = current.find((cartItem) => cartItem.id === item.id);

      if (existing) {
        return current.map((cartItem) =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem
        );
      }

      return [...current, { ...item, quantity: 1 }];
    });
  };

  const updateQuantity = (id: number, change: number) => {
    if (isPrinting) return;

    setCart((current) =>
      current
        .map((item) =>
          item.id === id
            ? { ...item, quantity: item.quantity + change }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const subtotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const totalQuantity = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  useEffect(() => {
    let active = true;

    const restoreOrder = async () => {
      try {
        const recentOrders = await window.sgvPOS.database.getRecentOrders(500);

        const pendingOrder = recentOrders
          .filter((order) => order.status === "PENDING_PRINT")
          .sort((a, b) => a.id - b.id)[0];

        if (pendingOrder) {
          const details = await window.sgvPOS.database.getOrderDetails(
            pendingOrder.order_number
          );

          if (!active) return;

          if (details) {
            const storedItems = details.items as Array<{
              menu_item_id: number;
              item_name: string;
              category: string;
              unit_price: number;
              quantity: number;
            }>;

            setOrderNumber(
              Number(pendingOrder.order_number.replace(/^#/, "")) || 1
            );

            setOrderType(
              details.order_type as "Dine-in" | "Takeaway"
            );

            setCart(
              storedItems.map((item) => ({
                id: item.menu_item_id,
                name: item.item_name,
                category: item.category,
                price: item.unit_price,
                quantity: item.quantity
              }))
            );

            return;
          }
        }

        const nextOrderNumber =
          await window.sgvPOS.database.getNextOrderNumber();

        if (active) {
          setOrderNumber(
            Number(nextOrderNumber.replace(/^#/, "")) || 1
          );
        }
      } catch (error) {
        console.error("Unable to restore SGV order:", error);

        if (active) {
          window.alert(
            "Unable to load saved order information. Please restart SGV POS and try again."
          );
        }
      }
    };

    void restoreOrder();

    return () => {
      active = false;
    };
  }, []);

  const handleProceedToBill = async () => {
    if (cart.length === 0 || isPrinting) return;

    setIsPrinting(true);

    try {
      const saved = await window.sgvPOS.database.savePendingOrder({
        orderNumber: orderId,
        orderType,
        items: cart.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          quantity: item.quantity
        }))
      });

      if (saved.status !== "PENDING_PRINT") {
        throw new Error("Order could not be saved as pending.");
      }

      const snapshot: BillSnapshot = {
        orderId,
        orderType,
        date: new Date().toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        }),
        items: cart.map((item) => ({ ...item })),
        subtotal,
        totalQuantity
      };

      setBillToPrint(snapshot);
    } catch (error) {
      setIsPrinting(false);

      const message =
        error instanceof Error ? error.message : "Unknown database error";

      window.alert(
        `Order could not be saved: ${message}\n\nYour cart has been preserved.`
      );
    }
  };

  useEffect(() => {
    if (!billToPrint) return;

    let cancelled = false;
    let firstFrame = 0;
    let secondFrame = 0;

    const printReceipt = async () => {
      try {
        const result = await window.sgvPOS.printBill();

        if (cancelled) return;

        if (!result.success) {
          window.alert(
            `Bill printing failed: ${result.error || "Printer unavailable."}\n\nYour order is safely saved and can be retried.`
          );
          return;
        }

        try {
          const completion = await window.sgvPOS.database.completeOrder(
            billToPrint.orderId
          );

          if (!completion.success) {
            throw new Error("Database did not confirm order completion.");
          }
        } catch (error) {
          console.error("Printed bill completion error:", error);

          window.alert(
            "The printer reported success, but the database could not confirm order completion. Do not print this bill again until the order status has been checked."
          );

          return;
        }

        if (cancelled) return;

        setCart([]);
        setCategory("All");
        setOrderType("Dine-in");

        try {
          const nextNumber =
            await window.sgvPOS.database.getNextOrderNumber();

          if (!cancelled) {
            setOrderNumber(
              Number(nextNumber.replace(/^#/, "")) || 1
            );
          }
        } catch (error) {
          console.error("Unable to retrieve next order number:", error);
          setOrderNumber((current) => current + 1);
        }
      } catch (error) {
        if (!cancelled) {
          const message =
            error instanceof Error ? error.message : "Unknown printing error";

          window.alert(
            `Unable to print the bill: ${message}\n\nYour order remains saved and has not been cleared.`
          );
        }
      } finally {
        if (!cancelled) {
          setIsPrinting(false);
          setBillToPrint(null);
        }
      }
    };

    firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        void printReceipt();
      });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [billToPrint]);

  return (
    <div className="app">
      <header className="topbar no-print">
        <div>
          <div className="brand">SGV</div>
          <div className="brand-subtitle">Sri Gayatri Vilas</div>
        </div>

        <button
          type="button"
          className="header-center pos-terminal-nav-btn"
          disabled={isPrinting}
          onClick={() => {
            setShowHistory(false);
            setShowReports(false);
            setShowMenuManagement(false);
            setShowWebsiteAdmin(false);
          }}
        >
          <span className="status-dot"></span>
          POS Terminal
        </button>

        <div className="header-nav">
          <button
            className="history-nav-btn"
            disabled={isPrinting}
            onClick={() => {
              setShowReports(false);
              setShowMenuManagement(false);
              setShowWebsiteAdmin(false);
              setShowHistory(true);
            }}
          >
            Order History
          </button>

          <button
            className="reports-nav-btn"
            disabled={isPrinting}
            onClick={() => {
              setShowHistory(false);
              setShowMenuManagement(false);
              setShowWebsiteAdmin(false);
              setShowReports(true);
            }}
          >
            Sales Reports
          </button>

          <button
            className="menu-nav-btn"
            disabled={isPrinting}
            onClick={() => {
              setShowHistory(false);
              setShowReports(false);
              setShowWebsiteAdmin(false);
              setShowMenuManagement(true);
            }}
          >
            Menu Management
          </button>
          <button
            className="website-admin-nav-btn"
            disabled={isPrinting}
            onClick={() => {
              setShowHistory(false);
              setShowReports(false);
              setShowMenuManagement(false);
              setShowWebsiteAdmin(true);
            }}
          >
            Website Admin
          </button>
        </div>

        <div className="header-right">
          <div className="date">
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "2-digit",
              month: "short",
              year: "numeric"
            })}
          </div>
          <div className="cashier">Cashier • Admin</div>
        </div>
      </header>

      {showHistory ? (
        <OrderHistory onBack={() => setShowHistory(false)} />
      ) : showReports ? (
        <SalesReports onBack={() => setShowReports(false)} />
      ) : showMenuManagement ? (
        <MenuManagement onBack={() => setShowMenuManagement(false)} />
      ) : showWebsiteAdmin ? (
        <section className="website-admin-page">
          <iframe
            className="website-admin-frame"
            src="https://srigayatrivilas.in/admin"
            title="Sri Gayatri Vilas Website Administration"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-forms allow-scripts allow-same-origin allow-downloads allow-popups allow-modals"
          />
        </section>
      ) : (
      <main className="pos-layout no-print">
        <section className="menu-section">
          <div className="section-heading">
            <div>
              <h1>New Order</h1>
              <p>{menuLoading ? "Loading saved menu..." : "Select items to add to the customer bill"}</p>
            </div>

            <div className="order-type">
              <button
                className={orderType === "Dine-in" ? "active" : ""}
                disabled={isPrinting}
                onClick={() => setOrderType("Dine-in")}
              >
                Dine-in
              </button>

              <button
                className={orderType === "Takeaway" ? "active" : ""}
                disabled={isPrinting}
                onClick={() => setOrderType("Takeaway")}
              >
                Takeaway
              </button>
            </div>
          </div>

          <div className="categories">
            {["All", ...menuCategories].map((item) => (
              <button
                key={item}
                disabled={isPrinting}
                className={category === item ? "category active" : "category"}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="menu-grid">
            {filteredItems.map((item) => (
              <button
                className="menu-card"
                key={item.id}
                disabled={isPrinting}
                onClick={() => addToCart(item)}
              >
                <div className="food-icon">🍽️</div>
                <div className="food-name">{item.name}</div>
                <div className="food-category">{item.category}</div>
                <div className="food-price">₹{item.price}</div>
              </button>
            ))}
          </div>
        </section>

        <aside className="order-panel">
          <div className="order-header">
            <div>
              <h2>Current Order</h2>
              <span>Order {orderId}</span>
            </div>

            <button
              className="clear-btn"
              disabled={isPrinting}
              onClick={() => setCart([])}
            >
              Clear
            </button>
          </div>

          <div className="cart-items">
            {cart.length === 0 ? (
              <div className="empty-cart">
                <div className="empty-icon">🛒</div>
                <strong>No items yet</strong>
                <p>Tap a menu item to add it to the order</p>
              </div>
            ) : (
              cart.map((item) => (
                <div className="cart-item" key={item.id}>
                  <div className="cart-item-info">
                    <strong>{item.name}</strong>
                    <span>₹{item.price} each</span>
                  </div>

                  <div className="quantity">
                    <button
                      disabled={isPrinting}
                      onClick={() => updateQuantity(item.id, -1)}
                    >
                      −
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      disabled={isPrinting}
                      onClick={() => updateQuantity(item.id, 1)}
                    >
                      +
                    </button>
                  </div>

                  <strong className="item-total">
                    ₹{item.price * item.quantity}
                  </strong>
                </div>
              ))
            )}
          </div>

          <div className="checkout-footer">
            <div className="bill-summary">
              <div>
                <span>Subtotal</span>
                <strong>₹{subtotal}</strong>
              </div>

              <div>
                <span>Tax</span>
                <strong>₹0</strong>
              </div>

              <div className="grand-total">
                <span>Total</span>
                <strong>₹{subtotal}</strong>
              </div>
            </div>

            <button
              className="payment-btn"
              disabled={cart.length === 0 || isPrinting}
              onClick={handleProceedToBill}
            >
              {isPrinting ? "Printing Bill..." : "Proceed to Bill"}
            </button>
          </div>
        </aside>
      </main>
      )}

      {billToPrint && (
        <section className="print-receipt" aria-hidden="true">
          <header className="print-receipt-head">
            <h1>SRI GAYATRI VILAS</h1>
            <p>TIFFINS & MEALS</p>
            <div className="print-rule"></div>
            <strong>CASH BILL</strong>
          </header>

          <div className="print-receipt-meta">
            <p><span>Bill No.</span><strong>{billToPrint.orderId}</strong></p>
            <p><span>Date</span><strong>{billToPrint.date}</strong></p>
            <p><span>Type</span><strong>{billToPrint.orderType}</strong></p>
            <p><span>Payment</span><strong>Cash</strong></p>
          </div>

          <div className="print-receipt-items">
            {billToPrint.items.map((item) => (
              <div className="print-order-item" key={item.id}>
                <strong className="print-order-item-name">{item.name}</strong>
                <div className="print-order-item-row">
                  <span>{item.quantity} x ₹{item.price}</span>
                  <strong>₹{item.price * item.quantity}</strong>
                </div>
              </div>
            ))}
          </div>

          <div className="print-receipt-total">
            <p><span>Total Items</span><strong>{billToPrint.totalQuantity}</strong></p>
            <p><span>Subtotal</span><strong>₹{billToPrint.subtotal}</strong></p>
            <p><span>Tax</span><strong>₹0</strong></p>
            <h2><span>GRAND TOTAL</span><strong>₹{billToPrint.subtotal}</strong></h2>
          </div>

          <footer className="print-receipt-thanks">
            <strong>Thank you for visiting!</strong>
            <p>Freshly prepared with love.</p>
            <p>Visit Again</p>
          </footer>
        </section>
      )}
    </div>
  );
}

type ActivationViewStatus = {
  activated: boolean;
  machineFingerprint: string;
  message?: string;
  license?: {
    licenseId: string;
    customer: string;
    issuedAt: string;
    expiresAt: string | null;
  };
};

function ActivationGate() {
  const [status, setStatus] = useState<ActivationViewStatus | null>(null);
  const [licenseKey, setLicenseKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;

    window.sgvPOS.getActivationStatus()
      .then((result) => {
        if (!mounted) return;

        setStatus(result);

        if (
          !result.activated &&
          result.message !== "This installation has not been activated."
        ) {
          setError(result.message || "Activation is required.");
        }
      })
      .catch(() => {
        if (mounted) {
          setError("Unable to check activation. Please restart SGV POS.");
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  async function handleActivation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!licenseKey.trim() || busy) return;

    setBusy(true);
    setError("");

    try {
      const result = await window.sgvPOS.activateLicense(licenseKey.trim());

      if (!result.success) {
        setError(result.message || "Activation failed.");
        return;
      }

      setStatus((current) => ({
        activated: true,
        machineFingerprint: current?.machineFingerprint || "",
        license: result.license
      }));
    } catch {
      setError("Activation could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (status?.activated) {
    return <App />;
  }

  const cardStyle: React.CSSProperties = {
    width: "100%",
    maxWidth: 470,
    boxSizing: "border-box",
    padding: 34,
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: 18,
    boxShadow: "0 18px 55px rgba(15, 23, 42, 0.08)"
  };

  if (!status) {
    return (
      <div style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "#f3f6fb",
        color: "#475569",
        fontFamily: "Segoe UI, sans-serif"
      }}>
        Checking SGV POS activation...
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      padding: 24,
      boxSizing: "border-box",
      background: "#f3f6fb",
      fontFamily: "Segoe UI, sans-serif"
    }}>
      <div style={cardStyle}>
        <div style={{
          color: "#2563eb",
          fontSize: 12,
          fontWeight: 800,
          letterSpacing: "2px",
          marginBottom: 12
        }}>
          SRI GAYATRI VILAS
        </div>

        <h1 style={{
          margin: "0 0 10px",
          fontSize: 27,
          color: "#172033"
        }}>
          Activate SGV POS
        </h1>

        <p style={{
          color: "#64748b",
          fontSize: 14,
          lineHeight: 1.6,
          marginBottom: 25
        }}>
          This installation needs a valid activation license before the
          restaurant billing system can be used.
        </p>

        <label style={{
          display: "block",
          fontSize: 13,
          fontWeight: 700,
          color: "#334155",
          marginBottom: 9
        }}>
          THIS COMPUTER'S ACTIVATION ID
        </label>

        <textarea
          readOnly
          value={status.machineFingerprint}
          rows={2}
          onFocus={(event) => event.currentTarget.select()}
          style={{
            width: "100%",
            boxSizing: "border-box",
            resize: "none",
            padding: 13,
            border: "1px solid #cbd5e1",
            borderRadius: 9,
            background: "#f8fafc",
            color: "#334155",
            fontFamily: "Consolas, monospace",
            fontSize: 13,
            letterSpacing: "1px",
            marginBottom: 22
          }}
        />

        <form onSubmit={handleActivation}>
          <label style={{
            display: "block",
            fontSize: 13,
            fontWeight: 700,
            color: "#334155",
            marginBottom: 9
          }}>
            ACTIVATION LICENSE
          </label>

          <textarea
            value={licenseKey}
            onChange={(event) => setLicenseKey(event.target.value)}
            placeholder="Paste your activation license here"
            required
            rows={4}
            spellCheck={false}
            style={{
              width: "100%",
              boxSizing: "border-box",
              resize: "vertical",
              padding: 13,
              border: "1px solid #cbd5e1",
              borderRadius: 9,
              outlineColor: "#2563eb",
              fontFamily: "Consolas, monospace",
              fontSize: 12,
              marginBottom: 14
            }}
          />

          {error && (
            <div style={{
              padding: 11,
              marginBottom: 14,
              borderRadius: 8,
              background: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#b91c1c",
              fontSize: 13,
              lineHeight: 1.5
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !licenseKey.trim()}
            style={{
              width: "100%",
              padding: "14px 18px",
              border: "none",
              borderRadius: 9,
              background: busy ? "#94a3b8" : "#2563eb",
              color: "#ffffff",
              fontSize: 14,
              fontWeight: 700,
              cursor: busy ? "wait" : "pointer"
            }}
          >
            {busy ? "VERIFYING LICENSE..." : "ACTIVATE SGV POS"}
          </button>
        </form>

        <p style={{
          color: "#94a3b8",
          fontSize: 11,
          lineHeight: 1.5,
          textAlign: "center",
          marginTop: 21,
          marginBottom: 0
        }}>
          Contact your SGV software provider for an activation license.
        </p>
      </div>
    </div>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ActivationGate />
  </React.StrictMode>
);
