export {};

type SGVOrderItem = {
  id: number;
  name: string;
  category: string;
  price: number;
  quantity: number;
};

type SGVOrder = {
  orderNumber: string;
  orderType: "Dine-in" | "Takeaway";
  items: SGVOrderItem[];
};

type SGVOrderResult = {
  id: number;
  status: "PENDING_PRINT" | "COMPLETED";
  alreadyExists: boolean;
};

type SGVOrderRecord = {
  id: number;
  order_number: string;
  created_at: string;
  sales_date: string;
  order_type: string;
  payment_method: string;
  item_count: number;
  subtotal: number;
  tax: number;
  total: number;
  status: string;
};

type SGVMenuItem = {
  id: number;
  name: string;
  category: string;
  price: number;
  available: boolean;
  active: boolean;
};

type SGVMenuItemInput = {
  id?: number;
  name: string;
  category: string;
  price: number;
  available?: boolean;
};

declare global {
  interface Window {
    sgvPOS: {
      printBill: () => Promise<{
        success: boolean;
        error: string | null;
      }>;

      database: {
        getNextOrderNumber: () => Promise<string>;

        savePendingOrder: (
          order: SGVOrder
        ) => Promise<SGVOrderResult>;

        completeOrder: (
          orderNumber: string
        ) => Promise<{
          success: boolean;
          alreadyCompleted: boolean;
        }>;

        getRecentOrders: (
          limit?: number
        ) => Promise<SGVOrderRecord[]>;

        getOrderDetails: (
          orderNumber: string
        ) => Promise<
          (SGVOrderRecord & { items: unknown[] }) | null
        >;

        getDailyReport: (
          fromDate: string,
          toDate: string
        ) => Promise<{
          summary: unknown[];
          items: unknown[];
        }>;

        initializeMenu: (
          items: SGVMenuItemInput[]
        ) => Promise<{
          seeded: boolean;
          count: number;
        }>;

        getMenuItems: (
          includeInactive?: boolean
        ) => Promise<SGVMenuItem[]>;

        getMenuCategories: () => Promise<string[]>;

        saveMenuItem: (
          item: SGVMenuItemInput
        ) => Promise<SGVMenuItem>;

        setMenuAvailability: (
          id: number,
          available: boolean
        ) => Promise<boolean>;

        setMenuActive: (
          id: number,
          active: boolean
        ) => Promise<boolean>;
      };
    };
  }
}
