import React, { useCallback, useEffect, useState } from "react";

type OrderRecord = Awaited<
  ReturnType<typeof window.sgvPOS.database.getRecentOrders>
>[number];

type OrderDetails = NonNullable<
  Awaited<
    ReturnType<typeof window.sgvPOS.database.getOrderDetails>
  >
>;

type OrderItemRecord = {
  menu_item_id: number;
  item_name: string;
  category: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

type Props = {
  onBack: () => void;
};

const money = (amount: number) =>
  `₹${Number(amount || 0).toLocaleString("en-IN")}`;

function OrderHistory({ onBack }: Props) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [selectedOrder, setSelectedOrder] =
    useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState("");

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await window.sgvPOS.database.getRecentOrders(200);
      setOrders(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load order history."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const openOrder = async (orderNumber: string) => {
    setDetailsLoading(true);
    setError("");

    try {
      const result =
        await window.sgvPOS.database.getOrderDetails(orderNumber);

      setSelectedOrder(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load order details."
      );
    } finally {
      setDetailsLoading(false);
    }
  };

  const selectedItems =
    (selectedOrder?.items ?? []) as OrderItemRecord[];

  return (
    <main className="history-screen">
      <header className="history-heading">
        <div>
          <p className="history-eyebrow">SGV MANAGEMENT</p>
          <h1>Order History</h1>
          <p>View recently saved restaurant bills and order details.</p>
        </div>

        <div className="history-heading-actions">
          <button
            className="history-refresh"
            onClick={() => void loadOrders()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>

          <button className="history-back" onClick={onBack}>
            Back to POS
          </button>
        </div>
      </header>

      {error && (
        <div className="history-error" role="alert">
          {error}
        </div>
      )}

      <div className="history-layout">
        <section className="history-list-panel">
          <div className="history-panel-heading">
            <h2>Recent Orders</h2>
            <span>{orders.length} records</span>
          </div>

          {loading ? (
            <div className="history-empty">Loading orders...</div>
          ) : orders.length === 0 ? (
            <div className="history-empty">
              <div className="history-empty-icon">🧾</div>
              <strong>No orders recorded yet</strong>
              <p>Completed bills will appear here.</p>
            </div>
          ) : (
            <div className="history-order-list">
              {orders.map((order) => (
                <button
                  key={order.id}
                  className={
                    selectedOrder?.id === order.id
                      ? "history-order selected"
                      : "history-order"
                  }
                  onClick={() => void openOrder(order.order_number)}
                >
                  <div className="history-order-top">
                    <strong>{order.order_number}</strong>
                    <span
                      className={
                        order.status === "COMPLETED"
                          ? "history-status completed"
                          : "history-status pending"
                      }
                    >
                      {order.status === "COMPLETED"
                        ? "Completed"
                        : "Pending print"}
                    </span>
                  </div>

                  <div className="history-order-bottom">
                    <span>
                      {new Date(order.created_at).toLocaleString("en-IN")}
                    </span>
                    <strong>{money(order.total)}</strong>
                  </div>

                  <div className="history-order-meta">
                    {order.order_type} · {order.item_count} items · Cash
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="history-details-panel">
          {!selectedOrder ? (
            <div className="history-empty">
              <div className="history-empty-icon">📋</div>
              <strong>Select an order</strong>
              <p>Choose an order to see its bill details.</p>
            </div>
          ) : detailsLoading ? (
            <div className="history-empty">Loading bill details...</div>
          ) : (
            <>
              <div className="history-panel-heading">
                <div>
                  <h2>Bill {selectedOrder.order_number}</h2>
                  <span>
                    {new Date(selectedOrder.created_at).toLocaleString("en-IN")}
                  </span>
                </div>

                <span
                  className={
                    selectedOrder.status === "COMPLETED"
                      ? "history-status completed"
                      : "history-status pending"
                  }
                >
                  {selectedOrder.status === "COMPLETED"
                    ? "Completed"
                    : "Pending print"}
                </span>
              </div>

              <div className="history-detail-meta">
                <div>
                  <span>Order Type</span>
                  <strong>{selectedOrder.order_type}</strong>
                </div>
                <div>
                  <span>Payment</span>
                  <strong>Cash</strong>
                </div>
              </div>

              <div className="history-items-heading">
                <span>Item</span>
                <span>Qty</span>
                <span>Rate</span>
                <span>Amount</span>
              </div>

              <div className="history-detail-items">
                {selectedItems.map((item) => (
                  <div
                    className="history-detail-item"
                    key={item.menu_item_id}
                  >
                    <strong>{item.item_name}</strong>
                    <span>{item.quantity}</span>
                    <span>{money(item.unit_price)}</span>
                    <strong>{money(item.line_total)}</strong>
                  </div>
                ))}
              </div>

              <div className="history-totals">
                <div>
                  <span>Total Items</span>
                  <strong>{selectedOrder.item_count}</strong>
                </div>
                <div>
                  <span>Subtotal</span>
                  <strong>{money(selectedOrder.subtotal)}</strong>
                </div>
                <div>
                  <span>Tax</span>
                  <strong>{money(selectedOrder.tax)}</strong>
                </div>
                <div className="history-grand-total">
                  <span>Grand Total</span>
                  <strong>{money(selectedOrder.total)}</strong>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default OrderHistory;
