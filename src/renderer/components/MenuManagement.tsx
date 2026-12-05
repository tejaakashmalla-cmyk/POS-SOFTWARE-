import React, { useCallback, useEffect, useMemo, useState } from "react";

type MenuItem = {
  id: number;
  name: string;
  category: string;
  price: number;
  available: boolean;
  active: boolean;
};

type Props = {
  onBack: () => void;
};

const money = (value: number) =>
  `₹${Number(value).toLocaleString("en-IN")}`;

function MenuManagement({ onBack }: Props) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [available, setAvailable] = useState(true);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await window.sgvPOS.database.getMenuItems(true);
      setItems(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load menu.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const categories = useMemo(
    () => [...new Set(items.filter((item) => item.active).map((item) => item.category))]
      .sort((a, b) => a.localeCompare(b)),
    [items]
  );

  const activeCount = items.filter((item) => item.active).length;
  const availableCount = items.filter(
    (item) => item.active && item.available
  ).length;

  const visibleItems = items.filter((item) => {
    const matchesStatus = showInactive ? !item.active : item.active;
    const matchesCategory =
      categoryFilter === "All" || item.category === categoryFilter;
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query);

    return matchesStatus && matchesCategory && matchesSearch;
  });

  const openAddForm = () => {
    setEditing(null);
    setName("");
    setCategory(categoryFilter !== "All" ? categoryFilter : "");
    setPrice("");
    setAvailable(true);
    setShowForm(true);
    setError("");
  };

  const openEditForm = (item: MenuItem) => {
    setEditing(item);
    setName(item.name);
    setCategory(item.category);
    setPrice(String(item.price));
    setAvailable(item.available);
    setShowForm(true);
    setError("");
  };

  const saveItem = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleanName = name.trim();
    const cleanCategory = category.trim();
    const numericPrice = Number(price);

    if (!cleanName || !cleanCategory) {
      setError("Enter both item name and category.");
      return;
    }

    if (
      !Number.isSafeInteger(numericPrice) ||
      numericPrice < 0 ||
      numericPrice > 1000000
    ) {
      setError("Enter a valid price in whole rupees.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await window.sgvPOS.database.saveMenuItem({
        ...(editing ? { id: editing.id } : {}),
        name: cleanName,
        category: cleanCategory,
        price: numericPrice,
        available
      });

      await loadItems();
      setShowForm(false);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save item.");
    } finally {
      setSaving(false);
    }
  };

  const toggleAvailability = async (item: MenuItem) => {
    try {
      setError("");
      await window.sgvPOS.database.setMenuAvailability(
        item.id,
        !item.available
      );
      await loadItems();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update availability."
      );
    }
  };

  const toggleActive = async (item: MenuItem) => {
    const action = item.active ? "deactivate" : "restore";

    if (
      !window.confirm(
        `Are you sure you want to ${action} "${item.name}"?`
      )
    ) {
      return;
    }

    try {
      setError("");
      await window.sgvPOS.database.setMenuActive(item.id, !item.active);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update item.");
    }
  };

  return (
    <main className="management-screen">
      <header className="management-heading">
        <div>
          <p className="management-eyebrow">SGV MANAGEMENT</p>
          <h1>Menu Management</h1>
          <p>Manage dishes, categories, prices and availability.</p>
        </div>

        <button className="history-back" onClick={onBack}>
          Back to POS
        </button>
      </header>

      <section className="menu-management-stats">
        <div>
          <span>Total active dishes</span>
          <strong>{activeCount}</strong>
        </div>
        <div>
          <span>Available now</span>
          <strong>{availableCount}</strong>
        </div>
        <div>
          <span>Inactive dishes</span>
          <strong>{items.length - activeCount}</strong>
        </div>
      </section>

      {error && (
        <div className="history-error" role="alert">
          {error}
        </div>
      )}

      <section className="management-toolbar">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search menu items or categories..."
          aria-label="Search menu"
        />

        <select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          aria-label="Filter by category"
        >
          <option value="All">All categories</option>
          {categories.map((entry) => (
            <option key={entry} value={entry}>{entry}</option>
          ))}
        </select>

        <button
          className="management-secondary-btn"
          onClick={() => setShowInactive((value) => !value)}
        >
          {showInactive ? "Show Active Items" : "Show Inactive Items"}
        </button>

        <button
          className="management-primary-btn"
          onClick={openAddForm}
          disabled={showInactive}
        >
          + Add Menu Item
        </button>
      </section>

      {showForm && (
        <form className="menu-edit-form" onSubmit={saveItem}>
          <div className="menu-form-heading">
            <div>
              <h2>{editing ? "Edit Menu Item" : "Add Menu Item"}</h2>
              <p>Changes are saved permanently on this computer.</p>
            </div>
            <button
              type="button"
              className="management-secondary-btn"
              onClick={() => setShowForm(false)}
              disabled={saving}
            >
              Cancel
            </button>
          </div>

          <div className="menu-form-fields">
            <label>
              Item name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={150}
                placeholder="e.g. Onion Dosa"
                required
              />
            </label>

            <label>
              Category
              <input
                list="sgv-menu-categories"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                maxLength={100}
                placeholder="e.g. Dosa's"
                required
              />
              <datalist id="sgv-menu-categories">
                {categories.map((entry) => (
                  <option key={entry} value={entry} />
                ))}
              </datalist>
            </label>

            <label>
              Price (₹)
              <input
                type="number"
                min="0"
                max="1000000"
                step="1"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="60"
                required
              />
            </label>
          </div>

          <label className="menu-availability-choice">
            <input
              type="checkbox"
              checked={available}
              onChange={(event) => setAvailable(event.target.checked)}
            />
            Available for customer orders
          </label>

          <button
            className="management-primary-btn"
            type="submit"
            disabled={saving}
          >
            {saving ? "Saving..." : editing ? "Save Changes" : "Add Item"}
          </button>
        </form>
      )}

      <section className="management-menu-panel">
        <div className="management-panel-heading">
          <div>
            <h2>{showInactive ? "Inactive Menu Items" : "Restaurant Menu"}</h2>
            <p>
              {loading
                ? "Loading saved menu..."
                : `${visibleItems.length} items shown`}
            </p>
          </div>

          <button
            className="management-refresh-btn"
            onClick={() => void loadItems()}
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="history-empty">Loading menu...</div>
        ) : visibleItems.length === 0 ? (
          <div className="history-empty">
            <div className="history-empty-icon">🍽️</div>
            <strong>No menu items found</strong>
            <p>Try another search or category.</p>
          </div>
        ) : (
          <div className="management-menu-list">
            {visibleItems.map((item) => (
              <article className="management-menu-row" key={item.id}>
                <div className="management-item-info">
                  <strong>{item.name}</strong>
                  <span>{item.category} · ID {item.id}</span>
                </div>

                <strong className="management-item-price">
                  {money(item.price)}
                </strong>

                <span
                  className={
                    item.active && item.available
                      ? "management-item-status available"
                      : "management-item-status unavailable"
                  }
                >
                  {!item.active
                    ? "Inactive"
                    : item.available
                      ? "Available"
                      : "Unavailable"}
                </span>

                <div className="management-item-actions">
                  {item.active ? (
                    <>
                      <button
                        className="management-secondary-btn"
                        onClick={() => openEditForm(item)}
                      >
                        Edit
                      </button>
                      <button
                        className="management-secondary-btn"
                        onClick={() => void toggleAvailability(item)}
                      >
                        {item.available ? "Mark Unavailable" : "Make Available"}
                      </button>
                      <button
                        className="management-delete-btn"
                        onClick={() => void toggleActive(item)}
                      >
                        Deactivate
                      </button>
                    </>
                  ) : (
                    <button
                      className="management-primary-btn"
                      onClick={() => void toggleActive(item)}
                    >
                      Restore Item
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default MenuManagement;
