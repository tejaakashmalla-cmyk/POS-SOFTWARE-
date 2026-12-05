import React, { useCallback, useEffect, useState } from "react";

type DailySummary = {
  sales_date: string;
  order_count: number;
  item_count: number;
  subtotal: number;
  tax: number;
  total: number;
};

type DailyItem = {
  menu_item_id: number;
  item_name: string;
  category: string;
  quantity: number;
  gross_total: number;
};

type Props = {
  onBack: () => void;
};

const money = (value: number) =>
  `₹${Number(value || 0).toLocaleString("en-IN")}`;

const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function SalesReports({ onBack }: Props) {
  const [fromDate, setFromDate] = useState(localDate);
  const [toDate, setToDate] = useState(localDate);
  const [summary, setSummary] = useState<DailySummary[]>([]);
  const [items, setItems] = useState<DailyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    if (fromDate > toDate) {
      setError("Start date cannot be later than end date.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await window.sgvPOS.database.getDailyReport(
        fromDate,
        toDate
      );

      setSummary(result.summary as DailySummary[]);
      setItems(result.items as DailyItem[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load sales report."
      );
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const totalSales = summary.reduce((sum, row) => sum + row.total, 0);
  const totalOrders = summary.reduce((sum, row) => sum + row.order_count, 0);
  const totalItems = summary.reduce((sum, row) => sum + row.item_count, 0);
  const averageOrder = totalOrders > 0 ? totalSales / totalOrders : 0;
  const bestSeller = items.length > 0 ? items[0] : null;

  return (
    <main className="reports-screen">
      <header className="reports-heading">
        <div>
          <p className="reports-eyebrow">SGV MANAGEMENT</p>
          <h1>Sales Reports</h1>
          <p>Understand restaurant sales and item performance.</p>
        </div>

        <button className="history-back" onClick={onBack}>
          Back to POS
        </button>
      </header>

      <section className="reports-filters">
        <div className="report-date-field">
          <label htmlFor="report-from">From date</label>
          <input
            id="report-from"
            type="date"
            value={fromDate}
            max={localDate()}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </div>

        <div className="report-date-field">
          <label htmlFor="report-to">To date</label>
          <input
            id="report-to"
            type="date"
            value={toDate}
            max={localDate()}
            onChange={(event) => setToDate(event.target.value)}
          />
        </div>

        <button
          className="report-generate-btn"
          disabled={loading}
          onClick={() => void loadReport()}
        >
          {loading ? "Loading..." : "Generate Report"}
        </button>
      </section>

      {error && (
        <div className="history-error" role="alert">
          {error}
        </div>
      )}

      <section className="reports-cards">
        <article className="report-card">
          <span>Total Sales</span>
          <strong>{money(totalSales)}</strong>
          <small>Completed cash bills</small>
        </article>

        <article className="report-card">
          <span>Completed Orders</span>
          <strong>{totalOrders}</strong>
          <small>Number of completed bills</small>
        </article>

        <article className="report-card">
          <span>Items Sold</span>
          <strong>{totalItems}</strong>
          <small>Total item quantities</small>
        </article>

        <article className="report-card">
          <span>Average Bill</span>
          <strong>{money(Math.round(averageOrder))}</strong>
          <small>Sales divided by orders</small>
        </article>
      </section>

      <section className="reports-best-seller">
        <div>
          <span>BEST-SELLING ITEM</span>
          <strong>{bestSeller ? bestSeller.item_name : "No sales yet"}</strong>
          <small>
            {bestSeller
              ? `${bestSeller.quantity} units sold`
              : "Completed sales will appear here."}
          </small>
        </div>

        <strong>
          {bestSeller ? money(bestSeller.gross_total) : "—"}
        </strong>
      </section>

      <section className="reports-table-panel">
        <div className="reports-panel-heading">
          <div>
            <h2>Daily Sales Breakdown</h2>
            <p>Daily totals retained in the local database.</p>
          </div>
          <span>{summary.length} days</span>
        </div>

        {summary.length === 0 ? (
          <div className="history-empty">
            <div className="history-empty-icon">📊</div>
            <strong>No completed sales in this date range</strong>
            <p>Try another date range or check back after completed bills.</p>
          </div>
        ) : (
          <div className="reports-table-wrap">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Orders</th>
                  <th>Items</th>
                  <th>Subtotal</th>
                  <th>Tax</th>
                  <th>Total Sales</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((row) => (
                  <tr key={row.sales_date}>
                    <td>{row.sales_date}</td>
                    <td>{row.order_count}</td>
                    <td>{row.item_count}</td>
                    <td>{money(row.subtotal)}</td>
                    <td>{money(row.tax)}</td>
                    <td><strong>{money(row.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="reports-table-panel">
        <div className="reports-panel-heading">
          <div>
            <h2>Item-wise Sales</h2>
            <p>Quantities and revenue grouped by menu item.</p>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="history-empty">
            <strong>No item sales available</strong>
          </div>
        ) : (
          <div className="reports-table-wrap">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Menu Item</th>
                  <th>Category</th>
                  <th>Quantity Sold</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.menu_item_id}>
                    <td><strong>{item.item_name}</strong></td>
                    <td>{item.category}</td>
                    <td>{item.quantity}</td>
                    <td><strong>{money(item.gross_total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default SalesReports;
