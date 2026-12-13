export type View = "store" | "game-topup" | "wallet" | "mini-games" | "orders";

export type ProductTone = "mint" | "coral" | "amber" | "blue" | "lavender" | "sand";

export interface Product {
  id: string;
  sku: string;
  title: string;
  shortName: string;
  type: string;
  category: string;
  categoryId: string | null;
  price: number;
  oldPrice?: number | null;
  stock?: number | null;
  stockMode: "tracked" | "unlimited";
  discountPercent?: number;
  imageUrl?: string | null;
  tone: ProductTone;
  icon: string;
  badge?: string | null;
  sold: string;
  rating: string;
  deliverySpeed: string;
  description: string;
  highlights: string[];
  requiresUid: boolean;
  uidLabel?: string | null;
  serverLabel?: string | null;
  productType: "digital" | "game_topup" | "wallet" | "angpao" | "mini_game";
  isFeatured: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export interface CartItem {
  product: Product;
  quantity: number;
}
