export type PaymentMethod = 'CASHIER' | 'QRIS';
export type PaymentStatus = 'UNPAID' | 'PAID';
export type OrderStatus = 'PENDING' | 'COOKING' | 'COMPLETED' | 'CANCELLED';

export interface CafeTable {
  id: string;
  table_number: number;
  qr_slug: string;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  sort_order: number;
}

export interface ModifierOption {
  id: string;
  group_id: string;
  name: string;
  extra_price: number;
  sort_order: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  is_required: boolean;
  max_select: number;
  sort_order: number;
  modifier_options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_available: boolean;
  sort_order: number;
  categories?: {
    id: string;
    name: string;
  };
  menu_modifier_links?: {
    sort_order: number;
    modifier_groups: ModifierGroup;
  }[];
}

export interface SelectedModifierSnapshot {
  group_name: string;
  option_name: string;
  extra_price: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  menu_name_snapshot: string;
  quantity: number;
  unit_price: number;
  selected_modifiers: SelectedModifierSnapshot[];
  item_notes: string | null;
  subtotal: number;
}

export interface Order {
  id: string;
  order_code: string;
  table_number: number;
  customer_name: string;
  customer_wa: string | null;
  notes: string | null;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
}