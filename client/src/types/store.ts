export type View = "store" | "game-topup" | "wallet" | "mini-games" | "orders";

export type ProductTone = "mint" | "coral" | "amber" | "blue" | "lavender" | "sand";

export interface Product {
  id: number;
  title: string;
  shortName: string;
  type: string;
  category: string;
  price: number;
  oldPrice?: number;
  stock?: number;
  discountPercent?: number;
  imageUrl?: string;
  tone: ProductTone;
  icon: string;
  badge?: string;
  sold: string;
  rating: string;
  deliverySpeed: string;
  description: string;
  highlights: string[];
  requiresUid: boolean;
  uidLabel?: string;
  serverLabel?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type OrderStatus = "preparing" | "delivering" | "completed";

export interface OrderRecord {
  id: string;
  productId: number;
  productTitle: string;
  productTone: ProductTone;
  productIcon: string;
  quantity: number;
  date: string;
  amount: number;
  status: OrderStatus;
  paymentMethod: string;
  targetAccount: string;
  digitalCode?: string;
  note: string;
}
