import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownLeft, ArrowRight, ArrowUpRight, BadgeCheck, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Copy,
  Dices, Flame, Gift, Headphones, Layers, LayoutGrid, LockKeyhole, Mail, Megaphone, Menu, MessageCircle, Minus, PackageCheck, TrendingUp,
  MessageSquareWarning, Plus, Search, Send, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star, Ticket, Users,
  Volume2, VolumeX, Wallet, X, Zap,
} from "lucide-react";
import { setPageLoading } from "@/components/DragonLoadingOverlay";
import { OrderCheckoutModal } from "@/components/OrderCheckoutModal";
import { UserAccountMenu } from "@/components/UserAccountMenu";
import { ProductArtwork } from "@/components/ProductArtwork";
import { bluearcApi, BlueArcApiError, type BlueArcOrder, type BlueArcUser, type EmailVerifyPerk, type FlashSaleConfig, type MiniGamePlayResult, type ReviewRecord, type StoreCatalog, type StorePulse, type SupportTicketRecord, type UserVipStatus, type WalletView } from "@/lib/bluearc-api";
import {
  parseMiniGamesConfig,
  parseStoreContact,
  parseStoreMenus,
  defaultQuickTiles,
  parseStoreTheme,
  readCachedCatalog,
  writeCachedCatalog,
  type AdminMiniGame,
} from "@/lib/store-config";
import { sound } from "@/lib/sound";
import type { CartItem, Product, View } from "@/types/store";

type PersonalDiscount = { percent: number; note?: string };

function money(value: number) {
  return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function dateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function isAvailable(product: Product) {
  return product.productType === "digital" && (product.stockMode === "unlimited" || (product.stock ?? 0) > 0);
}

function discountFor(product: Product) {
  if (product.oldPrice && product.oldPrice > product.price) return Math.round((1 - product.price / product.oldPrice) * 100);
  return 0;
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: "รอชำระเงิน", paid: "ชำระแล้ว", processing: "กำลังจัดส่ง", completed: "ส่งมอบแล้ว",
    failed: "ไม่สำเร็จ", cancelled: "ยกเลิก", refunded: "คืนเงินแล้ว",
  };
  return labels[status] || "กำลังตรวจสอบ";
}

function Brand({ name, logoUrl }: { name: string; logoUrl?: string }) {
  return (
    <span className="brand-lockup">
      {logoUrl ? <img src={logoUrl} alt={name} className="brand-custom-logo" /> : <span className="brand-symbol"><span /></span>}
      <span>{name}</span>
    </span>
  );
}

function OrderProductLabel({ order }: { order: BlueArcOrder }) {
  const item = order.items?.[0];
  return <div className="order-product-cell"><span className="order-product-icon">{item?.sku?.slice(0, 1) || "◆"}</span><div><b>{item?.title || "สินค้าในคำสั่งซื้อ"}</b><small>{item ? `จำนวน ${item.quantity} ชิ้น` : order.fulfillmentNote || "ทีมงานกำลังตรวจสอบ"}</small></div></div>;
}

const HOME_ACC_CACHE_KEY = "bluearc.home_account.cache.v1";
type HomeAccountCache = {
  user: BlueArcUser | null;
  isAdmin: boolean;
  personalDiscount: PersonalDiscount | null;
  emailVerified: boolean;
  emailVerifyPerk: EmailVerifyPerk | null;
  vipStatus: UserVipStatus | null;
  storePulse: StorePulse;
  wallet: WalletView | null;
  orders: BlueArcOrder[];
  freeSpins: number;
};
function readHomeAccountCache(): Partial<HomeAccountCache> | null {
  try {
    const raw = window.localStorage.getItem(HOME_ACC_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Partial<HomeAccountCache>) : null;
  } catch { return null; }
}
function writeHomeAccountCache(patch: Partial<HomeAccountCache>) {
  try {
    const prev = readHomeAccountCache() || {};
    window.localStorage.setItem(HOME_ACC_CACHE_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch { /* ignore */ }
}
function clearHomeAccountCache() {
  try { window.localStorage.removeItem(HOME_ACC_CACHE_KEY); } catch { /* ignore */ }
}

export default function Home() {
  const cachedInitial = useMemo(() => readCachedCatalog(), []);
  const cachedAccount = useMemo(() => readHomeAccountCache(), []);
  const [view, setView] = useState<View>("store");
  const [category, setCategory] = useState("ทั้งหมด");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [notice, setNotice] = useState("");
  const [catalog, setCatalog] = useState<StoreCatalog>(() => cachedInitial ?? { categories: [], products: [], media: {} });
  const [catalogLoading, setCatalogLoading] = useState(() => !cachedInitial);
  const [catalogError, setCatalogError] = useState("");
  const [user, setUser] = useState<BlueArcUser | null>(() => cachedAccount?.user ?? null);
  const [isAdmin, setIsAdmin] = useState(() => Boolean(cachedAccount?.isAdmin));
  const [personalDiscount, setPersonalDiscount] = useState<PersonalDiscount | null>(() => cachedAccount?.personalDiscount ?? null);
  const [emailVerified, setEmailVerified] = useState(() => Boolean(cachedAccount?.emailVerified));
  const [emailVerifyPerk, setEmailVerifyPerk] = useState<EmailVerifyPerk | null>(() => cachedAccount?.emailVerifyPerk ?? null);
  const [vipStatus, setVipStatus] = useState<UserVipStatus | null>(() => cachedAccount?.vipStatus ?? null);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [flashTick, setFlashTick] = useState(() => Date.now());
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimSubject, setClaimSubject] = useState("โค้ดใช้งานไม่ได้ / มีปัญหา");
  const [claimMessage, setClaimMessage] = useState("");
  const [claimBusy, setClaimBusy] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [addedReviews, setAddedReviews] = useState<ReviewRecord[]>([]);
  const [storePulse, setStorePulse] = useState<StorePulse>(() => cachedAccount?.storePulse ?? { memberCount: 0, soldCount: 0, recentPurchases: [] });
  const [wallet, setWallet] = useState<WalletView | null>(() => cachedAccount?.wallet ?? null);
  const [orders, setOrders] = useState<BlueArcOrder[]>(() => cachedAccount?.orders ?? []);
  const [freeSpins, setFreeSpins] = useState(() => Number(cachedAccount?.freeSpins ?? 0));
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountRefresh, setAccountRefresh] = useState(0);
  const [, setLocation] = useLocation();
  const [selectedOrder, setSelectedOrder] = useState<BlueArcOrder | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [quickViewQty, setQuickViewQty] = useState(1);
  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);
  const [checkoutQty, setCheckoutQty] = useState(1);
  const [giftLink, setGiftLink] = useState("");
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupMessage, setTopupMessage] = useState("");
  const [topupTone, setTopupTone] = useState<"success" | "warning" | "error" | "">("");
  const [redeemInput, setRedeemInput] = useState("");
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemMessage, setRedeemMessage] = useState("");
  const [redeemTone, setRedeemTone] = useState<"success" | "error" | "">("");
  const [orderFilter, setOrderFilter] = useState<"all" | "processing" | "completed">("all");
  const [infoModal, setInfoModal] = useState<"terms" | "privacy" | "contact" | null>(null);
  const [activeMiniGame, setActiveMiniGame] = useState<AdminMiniGame | null>(null);
  const [spinBusy, setSpinBusy] = useState(false);
  const [rollingIndex, setRollingIndex] = useState<number | null>(null);
  const [conveyorCards, setConveyorCards] = useState<AdminMiniGame["prizes"]>([]);
  const [conveyorOffset, setConveyorOffset] = useState(0);
  const [conveyorAnimate, setConveyorAnimate] = useState(false);
  const [gameResult, setGameResult] = useState<MiniGamePlayResult | null>(null);
  const [popupSlideIdx, setPopupSlideIdx] = useState(0);
  const [recentIdx, setRecentIdx] = useState(0);
  const [recentClosed, setRecentClosed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const notify = (message: string) => setNotice(message);

  useEffect(() => {
    let alive = true;
    if (!cachedInitial) setCatalogLoading(true);
    Promise.all([
      bluearcApi.getCatalog(),
      bluearcApi.getMe().catch(() => ({ user: null, isAdmin: false, personalDiscount: null, emailVerified: false, emailVerifyPerk: null })),
      bluearcApi.getStorePulse().catch(() => ({ memberCount: 0, soldCount: 0, recentPurchases: [] })),
    ]).then(([nextCatalog, account, pulse]) => {
      if (!alive) return;
      setCatalog(nextCatalog);
      writeCachedCatalog(nextCatalog);
      setUser(account.user);
      setIsAdmin(account.isAdmin);
      setPersonalDiscount(account.personalDiscount ?? null);
      setEmailVerified(Boolean(account.emailVerified));
      setEmailVerifyPerk(account.emailVerifyPerk ?? null);
      setVipStatus(account.vipStatus ?? null);
      setStorePulse(pulse);
      if (account.user) {
        writeHomeAccountCache({
          user: account.user,
          isAdmin: account.isAdmin,
          personalDiscount: account.personalDiscount ?? null,
          emailVerified: Boolean(account.emailVerified),
          emailVerifyPerk: account.emailVerifyPerk ?? null,
          vipStatus: account.vipStatus ?? null,
          storePulse: pulse,
        });
      } else {
        clearHomeAccountCache();
      }
      setCatalogError("");
    }).catch((error: unknown) => {
      if (!alive) return;
      if (!cachedInitial) {
        setCatalogError(error instanceof Error ? error.message : "เชื่อมต่อหน้าร้านไม่สำเร็จ");
      }
    }).finally(() => { if (alive) setCatalogLoading(false); });
    return () => { alive = false; };
  }, [cachedInitial]);

  useEffect(() => {
    let alive = true;
    if (!user) {
      setWallet(null);
      setOrders([]);
      setFreeSpins(0);
      setAccountLoading(false);
      setAccountError("");
      return () => { alive = false; };
    }
    if (wallet === null && orders.length === 0) setAccountLoading(true);
    setAccountError("");
    Promise.all([
      bluearcApi.getWallet(),
      bluearcApi.getOrders(),
      bluearcApi.getMiniGameStatus().catch(() => ({ freeSpins: 0 })),
      bluearcApi.getTickets().catch(() => ({ tickets: [] })),
    ]).then(([nextWallet, nextOrders, mgStatus, ticketRes]) => {
      if (!alive) return;
      setWallet(nextWallet);
      setOrders(nextOrders);
      setFreeSpins(mgStatus.freeSpins);
      setTickets(ticketRes.tickets || []);
      writeHomeAccountCache({ wallet: nextWallet, orders: nextOrders, freeSpins: mgStatus.freeSpins });
    }).catch((error: unknown) => {
      if (alive) {
        setWallet(null);
        setOrders([]);
        setAccountError(error instanceof Error ? error.message : "โหลดข้อมูลบัญชีไม่สำเร็จ");
      }
    }).finally(() => { if (alive) setAccountLoading(false); });
    return () => { alive = false; };
  }, [user, accountRefresh]);

  useEffect(() => {
    setPageLoading(catalogLoading);
    return () => setPageLoading(false);
  }, [catalogLoading]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const refreshCatalog = async () => {
    const next = await bluearcApi.getCatalog();
    setCatalog(next);
    writeCachedCatalog(next);
    setCatalogError("");
  };
  const refreshAccount = () => setAccountRefresh((value) => value + 1);

  const toggleSound = () => {
    const next = !soundOn;
    sound.enabled = next;
    setSoundOn(next);
    if (next) sound.playClick();
  };

  const storeContact = useMemo(() => parseStoreContact(catalog.media), [catalog.media]);
  const theme = useMemo(() => parseStoreTheme(catalog.media), [catalog.media]);

  const flashSale = useMemo<FlashSaleConfig>(() => {
    const raw = (catalog.media?.__publicFlashSale || {}) as Partial<FlashSaleConfig>;
    return {
      enabled: raw.enabled === true,
      title: typeof raw.title === "string" && raw.title ? raw.title : "⚡ FLASH SALE ดีลเดือดจำกัดเวลา",
      endsAt: typeof raw.endsAt === "string" ? raw.endsAt : null,
      accentColor: typeof raw.accentColor === "string" ? raw.accentColor : "#f97316",
      items: Array.isArray(raw.items) ? raw.items : [],
    };
  }, [catalog.media]);

  useEffect(() => {
    if (!flashSale.enabled) return;
    const id = window.setInterval(() => setFlashTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [flashSale.enabled]);

  const flashCountdown = useMemo(() => {
    if (!flashSale.enabled || flashSale.items.length === 0) return { active: false, h: "00", m: "00", s: "00" };
    if (!flashSale.endsAt) return { active: true, h: "23", m: "59", s: "59" };
    const diff = new Date(flashSale.endsAt).getTime() - flashTick;
    if (Number.isNaN(diff) || diff <= 0) return { active: false, h: "00", m: "00", s: "00" };
    const totalSec = Math.floor(diff / 1000);
    return {
      active: true,
      h: String(Math.floor(totalSec / 3600)).padStart(2, "0"),
      m: String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0"),
      s: String(totalSec % 60).padStart(2, "0"),
    };
  }, [flashSale, flashTick]);

  const flashItemMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!flashCountdown.active) return map;
    for (const it of flashSale.items) map.set(it.productId, it.discountPercent);
    return map;
  }, [flashSale.items, flashCountdown.active]);

  const reviewsByProduct = useMemo(() => {
    const pub = Array.isArray(catalog.media?.__publicReviews) ? (catalog.media.__publicReviews as ReviewRecord[]) : [];
    const seen = new Set<string>();
    const map = new Map<string, ReviewRecord[]>();
    for (const rv of [...addedReviews, ...pub]) {
      if (!rv?.id || seen.has(rv.id)) continue;
      seen.add(rv.id);
      const list = map.get(rv.productId) || [];
      list.push(rv);
      map.set(rv.productId, list);
    }
    return map;
  }, [catalog.media, addedReviews]);

  const submitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickViewProduct || !reviewComment.trim()) return;
    setReviewBusy(true);
    try {
      const res = await bluearcApi.createReview({ productId: quickViewProduct.id, rating: reviewRating, comment: reviewComment.trim() });
      setAddedReviews((prev) => [res.review, ...prev]);
      setReviewComment("");
      setReviewRating(5);
      notify("ส่งรีวิวขอบคุณสำหรับคะแนนของคุณ!");
    } catch (err) {
      notify(err instanceof Error ? err.message : "ส่งรีวิวไม่สำเร็จ");
    } finally {
      setReviewBusy(false);
    }
  };

  const submitClaimTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !claimMessage.trim()) return;
    setClaimBusy(true);
    try {
      const res = await bluearcApi.createTicket({
        orderId: selectedOrder.id,
        orderNumber: selectedOrder.orderNumber,
        subject: claimSubject,
        message: claimMessage.trim(),
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setClaimMessage("");
      setClaimOpen(false);
      notify("ส่งแจ้งเคลมถึงแอดมินเรียบร้อยแล้ว");
    } catch (err) {
      notify(err instanceof Error ? err.message : "ส่งแจ้งเคลมไม่สำเร็จ");
    } finally {
      setClaimBusy(false);
    }
  };
  const storeMenus = useMemo(() => parseStoreMenus(catalog.media), [catalog.media]);
  const miniGamesConfig = useMemo(() => parseMiniGamesConfig(catalog.media), [catalog.media]);
  const activeMiniGames = useMemo(
    () => (miniGamesConfig.enabled ? miniGamesConfig.games.filter((g) => g.enabled) : []),
    [miniGamesConfig],
  );

  const [promoPopupOpen, setPromoPopupOpen] = useState(false);
  const [surfacePref, setSurfacePref] = useState<"light" | "dark" | "system">(() => {
    try {
      const saved = window.localStorage.getItem("bluearc_surface_pref");
      if (saved === "light" || saved === "dark" || saved === "system") return saved;
    } catch {
      undefined;
    }
    return "system";
  });

  const handleSurfacePref = (next: "light" | "dark" | "system") => {
    setSurfacePref(next);
    try {
      window.localStorage.setItem("bluearc_surface_pref", next);
    } catch {
      undefined;
    }
  };

  const resolvedDark = surfacePref === "dark" || (surfacePref === "system" && theme.surfaceMode === "dark");

  const allPopupSlides = useMemo(() => {
    const arr = [theme.popupBannerUrl, ...(theme.popupSlides || [])].filter((u): u is string => Boolean(u && u.trim()));
    return Array.from(new Set(arr));
  }, [theme.popupBannerUrl, theme.popupSlides]);

  useEffect(() => {
    if (allPopupSlides.length === 0) return;
    try {
      const muteUntil = Number(window.localStorage.getItem("bluearc_popup_mute_until") || "0");
      if (muteUntil > Date.now()) return;
    } catch {
      undefined;
    }
    if (!window.sessionStorage.getItem("bluearc_popup_seen")) {
      setPopupSlideIdx(0);
      setPromoPopupOpen(true);
      window.sessionStorage.setItem("bluearc_popup_seen", "1");
    }
  }, [allPopupSlides.length]);

  useEffect(() => {
    if (storePulse.recentPurchases.length <= 1) return;
    const timer = window.setInterval(() => {
      setRecentIdx((prev) => (prev + 1) % storePulse.recentPurchases.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [storePulse.recentPurchases.length]);

  const isLightHex = (hex?: string) => {
    if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return false;
    const h = hex.trim().slice(1);
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) > 145;
  };

  const themeVars = useMemo(() => {
    const safeText = resolvedDark
      ? (theme.textColor && isLightHex(theme.textColor) ? theme.textColor : "#f8fafc")
      : (theme.textColor && !isLightHex(theme.textColor) ? theme.textColor : "#0f172a");
    const safeMuted = resolvedDark
      ? (theme.mutedTextColor && isLightHex(theme.mutedTextColor) ? theme.mutedTextColor : "#cbd5e1")
      : (theme.mutedTextColor && !isLightHex(theme.mutedTextColor) ? theme.mutedTextColor : "#475569");
    return {
      "--primary": theme.primaryColor,
      "--ba-accent": theme.accentColor,
      "--ba-text": safeText,
      "--ink": safeText,
      "--ba-muted": safeMuted,
      "--muted": safeMuted,
      ...(theme.desktopBgUrl ? { "--ba-bg-desktop": `url("${theme.desktopBgUrl}")` } : {}),
      ...(theme.tabletBgUrl ? { "--ba-bg-tablet": `url("${theme.tabletBgUrl}")` } : {}),
      ...(theme.mobileBgUrl ? { "--ba-bg-mobile": `url("${theme.mobileBgUrl}")` } : {}),
    } as CSSProperties;
  }, [resolvedDark, theme.primaryColor, theme.accentColor, theme.textColor, theme.mutedTextColor, theme.desktopBgUrl, theme.tabletBgUrl, theme.mobileBgUrl]);

  const products = useMemo<Product[]>(() => catalog.products.map((product) => ({
    ...product,
    category: product.category || "สินค้าทั่วไป",
    categoryId: product.categoryId || null,
    oldPrice: product.oldPrice ?? null,
    stock: product.stock ?? null,
    badge: product.badge || null,
    imageUrl: product.imageUrl || null,
    highlights: Array.isArray(product.highlights) ? product.highlights : [],
    sold: "",
    rating: "",
    deliverySpeed: product.deliverySpeed || "พร้อมจัดส่ง",
  })), [catalog.products]);

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "ทั้งหมด" || product.category === category;
    const matchesSearch = `${product.title} ${product.type} ${product.category}`.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  }), [category, products, search]);

  const visibleMiniGames = useMemo(() => {
    if (activeMiniGames.length === 0) return [];
    const matchesCat = category === "ทั้งหมด" || category === miniGamesConfig.categoryName;
    if (!matchesCat) return [];
    return activeMiniGames.filter((g) => `${g.title} ${g.description} ${miniGamesConfig.categoryName}`.toLowerCase().includes(search.toLowerCase()));
  }, [activeMiniGames, category, miniGamesConfig.categoryName, search]);

  const displayedOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    if (orderFilter === "completed") return orders.filter((order) => order.status === "completed");
    return orders.filter((order) => !["completed", "failed", "cancelled", "refunded"].includes(order.status));
  }, [orders, orderFilter]);

  const walletBalance = wallet?.balance ?? null;
  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartPrice = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const featuredProduct = products.find((product) => product.isFeatured && isAvailable(product)) || products.find(isAvailable);
  const categoryNames = useMemo(() => {
    const base = ["ทั้งหมด", ...catalog.categories.filter((item) => item.isActive !== false).map((item) => item.name)];
    if (activeMiniGames.length > 0 && !base.includes(miniGamesConfig.categoryName)) {
      base.push(miniGamesConfig.categoryName);
    }
    return base;
  }, [catalog.categories, activeMiniGames.length, miniGamesConfig.categoryName]);

  const selectedCategory = category === "ทั้งหมด" ? null : catalog.categories.find((item) => item.isActive !== false && item.name === category) || null;

  const switchView = (next: View) => {
    sound.playClick();
    setView(next);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const addToCart = (product: Product, quantity = 1) => {
    if (!isAvailable(product)) {
      notify("ขออภัย สินค้านี้หมดชั่วคราว");
      return;
    }
    sound.playClick();
    setCart((previous) => {
      const existing = previous.find((item) => item.product.id === product.id);
      const limit = product.stockMode === "unlimited" ? 20 : Math.min(20, product.stock || 0);
      if (!existing) return [...previous, { product, quantity: Math.min(limit, quantity) }];
      return previous.map((item) => item.product.id === product.id ? { ...item, quantity: Math.min(limit, item.quantity + quantity) } : item);
    });
    notify(`เพิ่ม ${product.title} ลงตะกร้าแล้ว`);
  };

  const openQuickView = (product: Product) => {
    sound.playClick();
    setQuickViewProduct(product);
    setQuickViewQty(1);
  };

  const openBuyModal = (product: Product, quantity = 1) => {
    if (!isAvailable(product)) {
      notify("ขออภัย สินค้านี้ยังไม่พร้อมจำหน่าย");
      return;
    }
    sound.playClick();
    setQuickViewProduct(null);
    setCheckoutProduct(product);
    const maximum = product.stockMode === "unlimited" ? 20 : Math.min(20, product.stock || 1);
    setCheckoutQty(Math.min(quantity, maximum));
  };

  const onOrderCreated = (order: BlueArcOrder) => {
    setOrders((previous) => [order, ...previous.filter((item) => item.id !== order.id)]);
    const purchased = order.items?.[0];
    if (purchased?.productId) {
      setCart((previous) => previous.map((item) => item.product.id === purchased.productId
        ? { ...item, quantity: Math.max(0, item.quantity - purchased.quantity) }
        : item).filter((item) => item.quantity > 0));
    }
    refreshAccount();
    void refreshCatalog().catch(() => undefined);
    notify(`สั่งซื้อ ${order.orderNumber || order.id} สำเร็จ · สถานะ: ${statusLabel(order.status)}`);
  };

  const submitGift = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) { setLocation("/login"); return; }
    const link = giftLink.trim();
    if (!link) return;
    setTopupBusy(true);
    setTopupMessage("");
    setTopupTone("");
    const requestKey = window.crypto.randomUUID();
    try {
      const result = await bluearcApi.topUpTrueMoney(link, requestKey);
      if (result.status === "success" && typeof result.amount === "number" && result.amount > 0) {
        setTopupTone("success");
        setTopupMessage(`เติมเงินเข้ากระเป๋าเรียบร้อยแล้ว ${money(result.amount)}`);
        sound.playSuccess();
        setGiftLink("");
        refreshAccount();
      } else if (result.status === "unknown") {
        setTopupTone("warning");
        setTopupMessage(result.message || "อยู่ระหว่างตรวจสอบซองของขวัญ กรุณารอสักครู่แล้วเช็กยอดอีกครั้ง");
      } else {
        setTopupTone("warning");
        setTopupMessage(result.message || "กำลังดำเนินการเติมเงินเข้ากระเป๋าของคุณ");
      }
    } catch (error) {
      const apiError = error instanceof BlueArcApiError ? error : null;
      if (apiError?.payload?.status === "error") {
        setTopupTone("error");
        setTopupMessage(typeof apiError.payload.error === "string" ? apiError.payload.error : apiError.message);
      } else if (apiError?.payload?.status === "unknown") {
        setTopupTone("warning");
        setTopupMessage(typeof apiError.payload.message === "string" ? apiError.payload.message : apiError.message);
      } else {
        setTopupTone("error");
        setTopupMessage(error instanceof Error ? error.message : "เติมเงินไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setTopupBusy(false);
    }
  };

  const submitRedeemCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) { setLocation("/login"); return; }
    const code = redeemInput.trim().toUpperCase();
    if (!code) return;
    setRedeemBusy(true);
    setRedeemMessage("");
    setRedeemTone("");
    try {
      const res = await bluearcApi.redeemCode(code);
      setRedeemTone("success");
      setRedeemMessage(res.message);
      setRedeemInput("");
      sound.playSuccess();
      refreshAccount();
    } catch (error) {
      setRedeemTone("error");
      setRedeemMessage(error instanceof Error ? error.message : "ไม่สามารถใช้โค้ดนี้ได้");
    } finally {
      setRedeemBusy(false);
    }
  };

  const signOut = async () => {
    try {
      await bluearcApi.signOut();
      setUser(null);
      setIsAdmin(false);
      setPersonalDiscount(null);
      setWallet(null);
      setOrders([]);
      setFreeSpins(0);
      notify("ออกจากระบบเรียบร้อยแล้ว");
    } catch (error) {
      notify(error instanceof Error ? error.message : "ออกจากระบบไม่สำเร็จ");
    }
  };

  const openMiniGameModal = (game: AdminMiniGame) => {
    setActiveMiniGame(game);
    setGameResult(null);
    setConveyorAnimate(false);
    setConveyorOffset(0);
    const base = game.prizes;
    if (base.length > 0) {
      const strip = Array.from({ length: 32 }, (_, i) => base[i % base.length]);
      setConveyorCards(strip);
    } else {
      setConveyorCards([]);
    }
  };

  const playMiniGame = async (game: AdminMiniGame) => {
    if (spinBusy || game.prizes.length === 0) return;
    if (!user) {
      setActiveMiniGame(null);
      setLocation("/login");
      return;
    }
    sound.playClick();
    setSpinBusy(true);
    setGameResult(null);
    setConveyorAnimate(false);
    setConveyorOffset(0);

    try {
      const result = await bluearcApi.playMiniGame(game.id);
      const winSlot = 24;
      const strip = Array.from({ length: 32 }, (_, i) => {
        if (i === winSlot) return result.prize;
        return game.prizes[(i * 7 + 3) % game.prizes.length];
      });
      setConveyorCards(strip);

      await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve(undefined))));
      setConveyorAnimate(true);
      const cardStep = 138;
      const jitter = Math.floor(Math.random() * 24) - 12;
      setConveyorOffset(-(winSlot * cardStep - 138 + jitter));

      await new Promise((resolve) => window.setTimeout(resolve, 3550));
      setGameResult(result);
      setFreeSpins(result.remainingFreeSpins);
      refreshAccount();
      sound.playSuccess();
    } catch (error) {
      notify(error instanceof Error ? error.message : "ไม่สามารถสุ่มรางวัลได้");
    } finally {
      setSpinBusy(false);
    }
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notify("คัดลอกข้อมูลแล้ว");
    } catch {
      notify("กรุณาคัดลอกข้อความด้วยตนเอง");
    }
  };

  const heroTitleLines = theme.heroTitle.split("\n");

  return <div className={`${resolvedDark ? "store-app store-dark" : "store-app"}${(theme.desktopBgUrl || theme.tabletBgUrl || theme.mobileBgUrl) ? " has-custom-bg" : ""}`} style={themeVars}>
    <div className="topline ba-topline-animated">
      <span className="topline-brand-pill"><Sparkles size={13} className="ba-spin-slow" /> {theme.brandName} Digital Store</span>
      <div className="topline-ticker-viewport" aria-label="ข้อความประกาศ">
        <div className="topline-ticker-track">
          <span>✦ {theme.toplineText || "ร้านค้าดิจิทัลพร้อมส่งอัตโนมัติ 24 ชม."}</span>
          <span>⚡ {theme.brandName} · เติมเงินไว ส่งโค้ดทันที</span>
          <span>✦ {theme.toplineText || "ร้านค้าดิจิทัลพร้อมส่งอัตโนมัติ 24 ชม."}</span>
          <span>⚡ {theme.brandName} · เติมเงินไว ส่งโค้ดทันที</span>
        </div>
      </div>
      <span className="live-status-pill"><span style={catalogError ? { background: "#ef4444" } : catalogLoading ? { background: "#f59e0b" } : undefined} /> {catalogError ? "กำลังปรับปรุง" : catalogLoading ? "กำลังเชื่อมต่อ" : "พร้อมบริการ"}</span>
    </div>

    <header className="store-header"><div className="header-inner">
      <button className="icon-button menu-button menu-button-left" aria-label="เปิดเมนู" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={21} /> : <Menu size={21} />}</button>
      <Link href="/" className="brand-link" onClick={() => switchView("store")}><Brand name={theme.brandName} logoUrl={theme.logoUrl} /></Link>
      <nav className={`main-nav ${mobileMenu ? "nav-open" : ""}`} aria-label="เมนูหลัก">
        {storeMenus.filter((m) => m.visible).map((m) => {
          if (m.id.startsWith("custom_") && m.customUrl && /^https?:\/\//i.test(m.customUrl)) {
            return (
              <a key={m.id} href={m.customUrl} target="_blank" rel="noopener noreferrer" className="nav-item" onClick={() => setMobileMenu(false)}>
                {m.label}
              </a>
            );
          }
          const isActive =
            (m.id === "home" && view === "store" && category === "ทั้งหมด") ||
            (m.id === "wallet" && view === "wallet") ||
            (m.id === "orders" && view === "orders") ||
            (m.id === "minigame" && view === "store" && category === miniGamesConfig.categoryName);
          const onNavClick = () => {
            if (m.id === "wallet") return switchView("wallet");
            if (m.id === "orders") return switchView("orders");
            if (m.id === "support") { setMobileMenu(false); setInfoModal("contact"); return; }
            if (m.id === "minigame") {
              switchView("store");
              setCategory(miniGamesConfig.categoryName);
              setTimeout(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }), 60);
              return;
            }
            if (m.id === "catalog") {
              switchView("store");
              setTimeout(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }), 60);
              return;
            }
            switchView("store");
            setCategory("ทั้งหมด");
          };
          return (
            <button key={m.id} className={isActive ? "nav-item active" : "nav-item"} onClick={onNavClick}>
              {m.label}
            </button>
          );
        })}
      </nav>
      <div className="header-actions">
        <button className="icon-button sound-toggle-btn" onClick={toggleSound} aria-label={soundOn ? "ปิดเสียงเอฟเฟกต์" : "เปิดเสียงเอฟเฟกต์"}>{soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
        {user ? <button className="balance-pill" onClick={() => switchView("wallet")}><Wallet size={16} /><span>{accountLoading ? "…" : walletBalance === null ? "กระเป๋าเงิน" : money(walletBalance)}</span></button> : <button className="balance-pill" onClick={() => setLocation("/register")}><Sparkles size={15} /><span>สมัครสมาชิก</span></button>}
        <button className="icon-button cart-button" aria-label="เปิดตะกร้า" onClick={() => setCartOpen(true)}><ShoppingCart size={19} /><span>{totalCartItems}</span></button>
        {user ? (
          <UserAccountMenu
            user={user}
            isAdmin={isAdmin}
            surfacePref={surfacePref}
            isDark={resolvedDark}
            onChangeSurfacePref={handleSurfacePref}
            walletBalance={walletBalance}
            freeSpins={freeSpins}
            personalDiscount={personalDiscount}
            vipStatus={vipStatus}
            onReferralApplied={refreshAccount}
            emailVerified={emailVerified}
            emailVerifyPerk={emailVerifyPerk}
            onEmailVerified={() => {
              setEmailVerified(true);
              void bluearcApi.getMe().then((acc) => {
                setPersonalDiscount(acc.personalDiscount ?? null);
                setEmailVerified(Boolean(acc.emailVerified));
              }).catch(() => undefined);
              refreshAccount();
            }}
            onUserUpdated={(nextUser) => setUser(nextUser)}
            onAccountSwitched={() => {
              void bluearcApi.getMe().then((acc) => {
                setUser(acc.user);
                setIsAdmin(acc.isAdmin);
                setPersonalDiscount(acc.personalDiscount ?? null);
                setEmailVerified(Boolean(acc.emailVerified));
                setEmailVerifyPerk(acc.emailVerifyPerk ?? null);
                refreshAccount();
              }).catch(() => undefined);
            }}
            onNavigateWallet={() => switchView("wallet")}
            onNavigateOrders={() => switchView("orders")}
            onNavigateMiniGames={() => {
              switchView("store");
              setCategory(miniGamesConfig.categoryName);
              setTimeout(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }), 60);
            }}
            onSignOut={signOut}
            notify={notify}
          />
        ) : (
          <button className="admin-link auth-login-link" onClick={() => setLocation("/login")}>เข้าสู่ระบบ</button>
        )}
        
      </div>
    </div>
    {(theme.marqueeText || theme.toplineText) && (
      <div className="marquee-trapezoid-wrap">
        <div className="marquee-trapezoid-bar">
          <span className="marquee-badge"><Megaphone size={13} /></span>
          <div className="marquee-track">
            <div className="marquee-scroll">
              <span>{theme.marqueeText || theme.toplineText}</span>
              <span className="marquee-dot">•</span>
              <span>{theme.brandName}</span>
              <span className="marquee-dot">•</span>
              <span>{theme.marqueeText || theme.toplineText}</span>
              <span className="marquee-dot">•</span>
              <span>{theme.brandName}</span>
            </div>
          </div>
        </div>
      </div>
    )}
    </header>

    {theme.particleMode && theme.particleMode !== "none" && (
      <div className={`particle-layer mode-${theme.particleMode}`} aria-hidden="true">
        {Array.from({ length: 14 }, (_, idx) => (
          <span key={idx} className={`particle-dot p-${idx + 1}`}>
            {theme.particleMode === "gaming" ? (idx % 3 === 0 ? "✦" : idx % 3 === 1 ? "◆" : "★") : theme.particleMode === "snow" ? "•" : "✦"}
          </span>
        ))}
      </div>
    )}

    <AnimatePresence>{notice && <motion.div className="toast-note" role="status" initial={{ opacity: 0, y: 18, scale: .95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 14, scale: .95 }}><BadgeCheck size={17} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="ปิดข้อความ"><X size={16} /></button></motion.div>}</AnimatePresence>

    <main className="content-width main-content">
      {catalogError && <div className="api-error-banner" role="alert"><CircleHelp size={17} /><span>ไม่สามารถโหลดรายการสินค้าได้ในขณะนี้ ({catalogError})</span><button onClick={() => { setCatalogLoading(true); void refreshCatalog().catch((error) => setCatalogError(error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ")).finally(() => setCatalogLoading(false)); }}>ลองอีกครั้ง</button></div>}
      {accountError && user && <div className="api-error-banner" role="alert"><CircleHelp size={17} /><span>ยังโหลดข้อมูลบัญชีไม่ได้ในขณะนี้: {accountError}</span><button onClick={refreshAccount}>ลองอีกครั้ง</button></div>}

      {view === "store" && <>
        {personalDiscount && personalDiscount.percent > 0 && (
          <div className="vip-store-banner" role="status">
            <Sparkles size={16} />
            <span>
              <b>สิทธิ์พิเศษของคุณ:</b> ลดทั้งร้าน <b>{personalDiscount.percent}%</b> ทุกคำสั่งซื้อ (คืนเงินส่วนลดเข้ากระเป๋าอัตโนมัติ)
              {personalDiscount.note ? ` · ${personalDiscount.note}` : ""}
            </span>
          </div>
        )}
        <section className="reco-welcome-hero">
          <div className="reco-live-pill">
            <span className="reco-live-dot" />
            <span>พร้อมให้บริการอัตโนมัติ 24 ชม.</span>
          </div>
          <h1>
            {heroTitleLines[0]}
            <span>{heroTitleLines.slice(1).join(" ") || theme.brandName}</span>
          </h1>
          <p>{theme.heroSubtitle}</p>
          <div className="reco-hero-actions">
            <button className="primary-button" onClick={() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" })}>
              ดูสินค้าทั้งหมด <ArrowRight size={16} />
            </button>
            <button className="reco-secondary-btn" onClick={() => switchView("wallet")}>
              <Wallet size={16} /> เติมเงิน
            </button>
          </div>

          <div className="reco-stats-grid" aria-label="สถิติร้านค้า">
            <div className="reco-stat-card">
              <div className="reco-stat-left">
                <span className="reco-stat-icon"><Users size={15} /></span>
                <span>ผู้ใช้งาน</span>
              </div>
              <strong>{storePulse.memberCount} <small>คน</small></strong>
            </div>
            <div className="reco-stat-card">
              <div className="reco-stat-left">
                <span className="reco-stat-icon"><LayoutGrid size={15} /></span>
                <span>หมวดหมู่</span>
              </div>
              <strong>{catalog.categories.length} <small>หมวด</small></strong>
            </div>
            <div className="reco-stat-card">
              <div className="reco-stat-left">
                <span className="reco-stat-icon"><PackageCheck size={15} /></span>
                <span>คลังสินค้า</span>
              </div>
              <strong>{products.reduce((s, p) => s + (p.stockMode === "unlimited" ? 1 : Number(p.stock ?? 0)), 0)} <small>ชิ้น</small></strong>
            </div>
            <div className="reco-stat-card">
              <div className="reco-stat-left">
                <span className="reco-stat-icon"><TrendingUp size={15} /></span>
                <span>ขายแล้ว</span>
              </div>
              <strong>{storePulse.soldCount} <small>ชิ้น</small></strong>
            </div>
          </div>
        </section>

        {theme.heroBannerUrl && (
          <section className="reco-banner-4x1">
            <img src={theme.heroBannerUrl} alt={theme.brandName} />
          </section>
        )}

        <section className="reco-quick-tiles" aria-label="เมนูลัด">
          {(theme.quickTiles && theme.quickTiles.length > 0 ? theme.quickTiles : defaultQuickTiles).slice(0, 4).map((tile) => {
            const onTileClick = () => {
              if (tile.action === "wallet") return switchView("wallet");
              if (tile.action === "orders") return switchView("orders");
              if (tile.action === "support") return setInfoModal("contact");
              if (tile.action === "minigame") {
                setCategory(miniGamesConfig.categoryName);
                setTimeout(() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" }), 60);
                return;
              }
              if (tile.action === "url" && tile.customUrl && /^https?:\/\//i.test(tile.customUrl)) {
                window.open(tile.customUrl, "_blank", "noopener,noreferrer");
                return;
              }
              document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
            };
            const tileActionClass =
              tile.action === "wallet" ? "is-wallet"
              : tile.action === "orders" ? "is-orders"
              : tile.action === "minigame" ? "is-minigame"
              : tile.action === "support" ? "is-support"
              : "is-catalog";
            const TileIcon =
              tile.action === "wallet" ? Wallet
              : tile.action === "orders" ? PackageCheck
              : tile.action === "minigame" ? Dices
              : tile.action === "support" ? Headphones
              : Sparkles;
            const tileTag =
              tile.action === "wallet" ? "AUTO 24H"
              : tile.action === "orders" ? "INSTANT"
              : tile.action === "minigame" ? "JACKPOT"
              : tile.action === "support" ? "ONLINE"
              : "EXPLORE";

            return (
              <button type="button" key={tile.id} className={`reco-quick-tile ${tileActionClass}`} onClick={onTileClick}>
                {tile.imageUrl ? (
                  <img src={tile.imageUrl} alt={tile.title} />
                ) : (
                  <div className="reco-quick-tile-ph">
                    <span className="reco-tile-watermark" aria-hidden="true"><TileIcon size={76} strokeWidth={1.4} /></span>
                    <div className="reco-tile-top">
                      <span className="reco-tile-badge">
                        {tile.action === "support" && <i className="reco-tile-pulse-dot" />}
                        {tileTag}
                      </span>
                      <span className="reco-tile-arrow" aria-hidden="true"><ArrowUpRight size={14} /></span>
                    </div>
                    <div className="reco-tile-body">
                      <div className="reco-tile-copy">
                        <strong>{tile.title}</strong>
                        <span>{tile.subtitle}</span>
                      </div>
                      <span className="reco-tile-orb" aria-hidden="true">
                        <TileIcon size={22} strokeWidth={2.2} />
                      </span>
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </section>

        {flashCountdown.active && (
          <section className="flash-sale-showcase" style={{ ["--flash-accent" as string]: flashSale.accentColor }}>
            <div className="flash-sale-head">
              <div className="flash-sale-title-wrap">
                <span className="flash-live-badge"><Zap size={13} /> FLASH DEAL</span>
                <h2>{flashSale.title}</h2>
              </div>
              <div className="flash-countdown-group" aria-label="เวลานับถอยหลัง Flash Sale">
                <div className="flash-digit-box"><b>{flashCountdown.h}</b><span>ชม.</span></div>
                <i>:</i>
                <div className="flash-digit-box"><b>{flashCountdown.m}</b><span>นาที</span></div>
                <i>:</i>
                <div className="flash-digit-box"><b>{flashCountdown.s}</b><span>วิ</span></div>
              </div>
            </div>
            <div className="flash-cards-rail">
              {flashSale.items.map((item) => {
                const prod = products.find((p) => p.id === item.productId);
                if (!prod) return null;
                const salePrice = Math.max(0, Math.round(prod.price * (1 - item.discountPercent / 100)));
                return (
                  <button type="button" key={prod.id} className="flash-mini-card" onClick={() => openQuickView(prod)}>
                    <span className="flash-pct-pill">-{item.discountPercent}%</span>
                    <div className="flash-mini-art">
                      <ProductArtwork productId={prod.id} tone={prod.tone} size="thumb" imageUrl={prod.imageUrl || undefined} icon={prod.icon} />
                    </div>
                    <div className="flash-mini-meta">
                      <strong>{prod.title}</strong>
                      <div className="flash-mini-prices">
                        <b>{money(salePrice)}</b>
                        <del>{money(prod.price)}</del>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="section-block product-section" id="catalog">
          <div className="section-heading"><div><span className="section-eyebrow">SHOP CATALOG</span><h2>สินค้าทั้งหมดในร้าน <span className="heading-dot">.</span></h2><p>เลือกหมวดหมู่ที่สนใจ หรือค้นหาสินค้าที่ต้องการได้เลย</p></div><button className="text-link" onClick={() => { setCategory("ทั้งหมด"); setSearch(""); }}>ดูทั้งหมด <ArrowRight size={15} /></button></div>
          <div className="filter-row"><div className="category-tabs">{categoryNames.map((name) => <button key={name} className={category === name ? "category-chip selected" : "category-chip"} onClick={() => setCategory(name)}>{name}</button>)}</div><label className="search-box"><Search size={16} /><input ref={searchInputRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ค้นหาสินค้าที่ต้องการ..." /></label></div>
          {selectedCategory?.bannerUrl && <div className="category-banner" role="group" aria-label={`แบนเนอร์หมวดหมู่ ${selectedCategory.name}`}><img src={selectedCategory.bannerUrl} alt="" aria-hidden="true" loading="lazy" /><div className="category-banner-copy"><span>หมวดหมู่สินค้า</span><h3>{selectedCategory.name}</h3>{selectedCategory.description && <p>{selectedCategory.description}</p>}</div></div>}

          {catalogLoading ? (
            <div className="product-grid" aria-label="กำลังโหลดสินค้า">
              {[0, 1, 2, 3].map((idx) => (
                <div className="product-card product-skeleton" key={idx}>
                  <div className="skeleton-box skeleton-art" />
                  <div className="skeleton-box skeleton-line short" />
                  <div className="skeleton-box skeleton-line" />
                  <div className="skeleton-box skeleton-line btn" />
                </div>
              ))}
            </div>
          ) : (
            <div className="product-grid">
              {visibleProducts.map((product) => {
                const available = isAvailable(product);
                return <motion.article className="product-card" key={product.id} whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 320, damping: 24 }}>
                  <div className="product-card-clickable" onClick={() => openQuickView(product)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") openQuickView(product); }}>
                    <div className={`product-art ${product.tone}`}><ProductArtwork productId={product.id} tone={product.tone} size="card" imageUrl={product.imageUrl || undefined} icon={product.icon} />{product.badge && <span className="product-badge">{product.badge}</span>}{!available && <span className="product-out-of-stock-chip">สินค้าหมด</span>}<span className="product-speed-pill"><ShieldCheck size={11} /> {product.stockMode === "unlimited" ? "พร้อมส่ง" : `เหลือ ${product.stock ?? 0}`}</span></div>
                    <div className="product-info-top">
                      <div className="product-type-row">
                        <span className="product-type">{product.category} <span className="type-dot">·</span> {product.type}</span>
                        {(() => {
                          const rvs = reviewsByProduct.get(product.id);
                          if (!rvs || rvs.length === 0) return null;
                          const avg = (rvs.reduce((s, r) => s + r.rating, 0) / rvs.length).toFixed(1);
                          return <span className="product-star-pill"><Star size={11} fill="currentColor" /> {avg} ({rvs.length})</span>;
                        })()}
                      </div>
                      <h3>{product.title}</h3>
                      <p>{product.description || ""}</p>
                    </div>
                  </div>
                  <div className="product-info-bottom"><div className="product-bottom"><div className="product-price-inline"><strong>{money(product.price)}</strong>{flashItemMap.has(product.id) ? <span className="product-discount-fire"><Zap size={12} className="fire-flicker-icon" /> Flash -{flashItemMap.get(product.id)}%</span> : discountFor(product) > 0 ? <span className="product-discount-fire"><Flame size={12} className="fire-flicker-icon" /> ลด {discountFor(product)}%</span> : null}{product.oldPrice && product.oldPrice > product.price && <del>{money(product.oldPrice)}</del>}</div></div><div className="product-action-row"><button className="buy-now-button" disabled={!available} onClick={() => openBuyModal(product)}>{available ? <>สั่งซื้อเลย <ArrowRight size={14} /></> : "สินค้าหมด"}</button><button className="add-button" disabled={!available} aria-label={`เพิ่ม ${product.title} ลงตะกร้า`} onClick={() => addToCart(product)}><Plus size={17} /></button></div></div>
                </motion.article>;
              })}

              {visibleMiniGames.map((game) => (
                <motion.article className="product-card" key={game.id} whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 320, damping: 24 }}>
                  <div className="product-card-clickable" onClick={() => openMiniGameModal(game)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") openMiniGameModal(game); }}>
                    <div className="product-art lavender">
                      <ProductArtwork productId={game.id} tone="lavender" size="card" imageUrl={game.prizes.find((p) => p.imageUrl)?.imageUrl || undefined} icon="🎁" />
                      {game.badge && <span className="product-badge">{game.badge}</span>}
                      <span className="product-speed-pill"><Dices size={11} /> {game.prizes.length} รางวัล</span>
                    </div>
                    <div className="product-info-top">
                      <span className="product-type">{miniGamesConfig.categoryName} <span className="type-dot">·</span> ลุ้นรางวัล</span>
                      <h3>{game.title}</h3>
                      <p>{game.description || "ร่วมสนุกลุ้นรับของรางวัลพิเศษจากทางร้าน"}</p>
                    </div>
                  </div>
                  <div className="product-info-bottom">
                    <div className="product-bottom"><div><strong>{game.price > 0 ? money(game.price) : "เล่นฟรี"}</strong></div></div>
                    <div className="product-action-row">
                      <button className="buy-now-button" onClick={() => openMiniGameModal(game)}>
                        ร่วมสนุกเลย <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          )}

          {!catalogLoading && visibleProducts.length === 0 && visibleMiniGames.length === 0 && (
            <div className="empty-state">
              <Search size={24} />
              <b>{products.length === 0 && activeMiniGames.length === 0 ? "ร้านค้ากำลังเตรียมสินค้าใหม่" : `ไม่พบรายการที่ตรงกับ “${search}”`}</b>
              <span>{products.length === 0 && activeMiniGames.length === 0 ? "แอดมินสามารถเพิ่มหมวดหมู่และสินค้าใหม่ได้จากหน้าหลังบ้าน" : "ลองเปลี่ยนคำค้นหาหรือเลือกดูหมวดหมู่อื่นดูนะครับ"}</span>
              {isAdmin && products.length === 0 && <Link href="/admin" className="primary-button">ไปหน้าหลังบ้าน <ArrowRight size={15} /></Link>}
            </div>
          )}
        </section>

        <section className="trust-row">
          <div><ShieldCheck size={20} /><span><b>อัปเดตสถานะจริง</b><small>เช็กความคืบหน้าและรับสินค้าได้ทันที</small></span></div>
          <div><Zap size={20} /><span><b>เติมเงิน & โค้ดไว</b><small>รองรับ TrueMoney Gift และโค้ดแจกรางวัล</small></span></div>
          <div><Headphones size={20} /><span><b>มีแอดมินคอยช่วย</b><small>ติดขัดตรงไหนทักหาทีมงานได้ทันที</small></span></div>
        </section>
      </>}

      {view === "wallet" && <section className="inner-page"><div className="breadcrumb">หน้าร้าน <span>/</span> กระเป๋าเงิน</div><div className="page-title-row"><div><span className="section-eyebrow">MY WALLET</span><h1>กระเป๋าเงินของฉัน</h1><p>เช็กยอดเงิน เติมซอง TrueMoney หรือกรอกโค้ดรับสิทธิ์ได้ที่นี่</p></div></div>
        {!user ? <div className="auth-required-card"><LockKeyhole size={24} /><h2>เข้าสู่ระบบเพื่อใช้งานกระเป๋าเงิน</h2><p>ยอดเงิน ประวัติการเติม และโค้ดรับสิทธิ์จะถูกเก็บไว้อย่างปลอดภัยในบัญชีของคุณ</p><button className="primary-button" onClick={() => setLocation("/login")}>เข้าสู่ระบบ / สมัครสมาชิก <ArrowRight size={15} /></button></div> : <>
          <div className="wallet-hero-card"><div><span className="wallet-label"><Wallet size={15} /> ยอดเงินคงเหลือในกระเป๋า</span><div className="wallet-total">{accountLoading ? <span className="skeleton-box ba-skel-wallet" /> : walletBalance === null ? "กำลังตรวจสอบยอด" : money(walletBalance)}</div><p>สิทธิ์สุ่มมินิเกมฟรีคงเหลือ: <b>{freeSpins} ครั้ง</b></p></div><div className="wallet-card-art"><span className="wallet-orbit orbit-a" /><span className="wallet-orbit orbit-b" /><span className="wallet-mark">{theme.brandName.slice(0, 2).toUpperCase()}</span><span className="wallet-card-label">{theme.brandName.toUpperCase()} · MEMBER WALLET</span></div></div>
          <div className="wallet-columns">
            <div className="wallet-left-stack">
              <div className="form-panel"><div className="panel-title"><div><h2>เติมเงินผ่านซองของขวัญ TrueMoney</h2><p>วางลิงก์ซองอั่งเปาเพื่อเติมเงินเข้ากระเป๋า</p></div><span className="channel-icon"><Gift size={18} /></span></div><div className="channel-selector"><div className="channel-option selected"><span className="channel-dot tm-dot">T</span><span><b>ซองของขวัญ TrueMoney</b><small>ยอดเงินเข้ากระเป๋าทันทีหลังตรวจสอบซองสำเร็จ</small></span><span className="radio-mark" /></div></div><form onSubmit={submitGift}><label className="field-label">ลิงก์ซองของขวัญ TrueMoney<input required type="url" value={giftLink} onChange={(event) => setGiftLink(event.target.value)} placeholder="https://gift.truemoney.com/campaign/?v=..." autoComplete="url" /></label><button className="primary-button form-submit" type="submit" disabled={topupBusy}>{topupBusy ? "กำลังตรวจสอบซองของขวัญ…" : "ยืนยันการเติมเงิน"} <ArrowRight size={17} /></button></form><div className="warning-note"><ShieldCheck size={15} /><span>ลิงก์ซองจะถูกใช้เติมเงินเพียงครั้งเดียว ไม่มีการหักซ้ำ หากพบปัญหาติดต่อแอดมินได้ทันที</span></div>{topupMessage && <div className={`topup-result ${topupTone}`} role="status"><b>{topupTone === "success" ? "เติมเงินสำเร็จ" : topupTone === "error" ? "เติมเงินไม่สำเร็จ" : "กำลังตรวจสอบ"}</b><span>{topupMessage}</span></div>}</div>

              <div className="form-panel">
                <div className="panel-title"><div><h2>กรอกโค้ด / แลกรับสิทธิ์</h2><p>ใช้ได้ทั้งโค้ดแจกเงิน โค้ดสุ่มมินิเกมฟรี และเช็กโค้ดส่วนลด</p></div><span className="channel-icon"><Ticket size={18} /></span></div>
                <form onSubmit={submitRedeemCode}>
                  <label className="field-label">รหัสโค้ด
                    <input required value={redeemInput} onChange={(e) => setRedeemInput(e.target.value.toUpperCase())} placeholder="เช่น WELCOME50 หรือ FREEGAME" maxLength={40} />
                  </label>
                  <button className="primary-button form-submit" type="submit" disabled={redeemBusy}>{redeemBusy ? "กำลังตรวจสอบโค้ด…" : "แลกโค้ดเลย"} <ArrowRight size={17} /></button>
                </form>
                {redeemMessage && <div className={`topup-result ${redeemTone}`} role="status"><b>{redeemTone === "success" ? "สำเร็จ" : "ไม่สามารถใช้โค้ดได้"}</b><span>{redeemMessage}</span></div>}
              </div>
            </div>

            <div className="history-panel"><div className="panel-title"><div><h2>ประวัติการใช้งานกระเป๋าเงิน</h2><p>รายการเติมเงินและการสั่งซื้อล่าสุด</p></div><button className="icon-button small-icon" onClick={refreshAccount} aria-label="รีเฟรชประวัติ"><ArrowDownLeft size={16} /></button></div><div className="wallet-history-list">{wallet?.history.map((item) => <div className="history-item" key={item.id}><span className="history-icon">{item.direction === "credit" ? <ArrowDownLeft size={17} /> : <ShoppingBag size={16} />}</span><span className="history-copy"><b>{item.description}</b><small>{dateTime(item.createdAt)}</small></span><strong className={item.direction === "credit" ? "amount-plus" : "amount-minus"}>{item.direction === "credit" ? "+" : "−"}{money(item.amount)}</strong></div>)}{!accountLoading && wallet?.history.length === 0 && <div className="empty-state"><Wallet size={22} /><b>ยังไม่มีรายการในกระเป๋าเงิน</b><span>เมื่อมีการเติมเงินหรือสั่งซื้อ รายการจะมาโชว์ตรงนี้ทันที</span></div>}</div></div>
          </div>
        </>}
      </section>}

      {view === "orders" && <section className="inner-page"><div className="breadcrumb">หน้าร้าน <span>/</span> คำสั่งซื้อของฉัน</div><div className="page-title-row"><div><span className="section-eyebrow">ORDER HISTORY</span><h1>รายการคำสั่งซื้อ</h1><p>ติดตามสถานะและดูรายละเอียดสินค้าที่คุณสั่งซื้อไว้</p></div></div>
        {!user ? <div className="auth-required-card"><LockKeyhole size={24} /><h2>เข้าสู่ระบบเพื่อดูคำสั่งซื้อ</h2><p>รายการสั่งซื้อทั้งหมดจะแสดงเฉพาะในบัญชีของคุณเท่านั้น</p><button className="primary-button" onClick={() => setLocation("/login")}>เข้าสู่ระบบ <ArrowRight size={15} /></button></div> : <div className="orders-panel"><div className="orders-toolbar"><div className="category-tabs"><button className={orderFilter === "all" ? "category-chip selected" : "category-chip"} onClick={() => setOrderFilter("all")}>ทั้งหมด ({orders.length})</button><button className={orderFilter === "processing" ? "category-chip selected" : "category-chip"} onClick={() => setOrderFilter("processing")}>กำลังจัดส่ง ({orders.filter((order) => !["completed", "failed", "cancelled", "refunded"].includes(order.status)).length})</button><button className={orderFilter === "completed" ? "category-chip selected" : "category-chip"} onClick={() => setOrderFilter("completed")}>ส่งมอบแล้ว ({orders.filter((order) => order.status === "completed").length})</button></div><button className="outline-button compact" onClick={refreshAccount}>อัปเดตสถานะ <ArrowDownLeft size={15} /></button></div>
          {accountLoading ? (
            <div className="ba-orders-skeleton" aria-label="กำลังโหลดคำสั่งซื้อ">
              {[0, 1, 2, 3].map((i) => (
                <div className="ba-order-skel-row" key={i}>
                  <div className="skeleton-box ba-skel-line w-35" />
                  <div className="skeleton-box ba-skel-line w-40" />
                  <div className="skeleton-box ba-skel-line w-20" />
                </div>
              ))}
            </div>
          ) : accountError ? <div className="empty-state" role="alert"><CircleHelp size={23} /><b>โหลดคำสั่งซื้อไม่สำเร็จ</b><span>{accountError}</span><button className="outline-button" onClick={refreshAccount}>ลองอีกครั้ง</button></div> : displayedOrders.length === 0 ? <div className="empty-state"><PackageCheck size={23} /><b>ยังไม่มีรายการคำสั่งซื้อ</b><span>ลองเลือกซื้อสินค้าสักชิ้น แล้วมาติดตามออเดอร์ได้ที่นี่เลย</span></div> : <div className="order-table-wrap"><table className="order-table"><thead><tr><th>เลขออเดอร์</th><th>สินค้า</th><th>วันที่สั่งซื้อ</th><th>ยอดรวม</th><th>สถานะ</th><th /></tr></thead><tbody>{displayedOrders.map((order) => <tr key={order.id}><td><b>{order.orderNumber}</b><small>{order.paymentMethod || "BlueArc Wallet"}</small></td><td><OrderProductLabel order={order} /></td><td>{dateTime(order.createdAt)}</td><td><b>{money(order.total)}</b></td><td><span className={`status-chip ${order.status === "completed" ? "status-done" : "status-processing"}`}><span />{statusLabel(order.status)}</span></td><td><button className="text-link small-link" onClick={() => setSelectedOrder(order)}>ดูรายละเอียด</button></td></tr>)}</tbody></table></div>}
        </div>}
      </section>}
    </main>

    <footer className="store-footer"><div className="content-width footer-inner"><div><Brand name={theme.brandName} logoUrl={theme.logoUrl} /><p>{theme.footerText}</p></div><div className="footer-links"><button onClick={() => setInfoModal("terms")}>ข้อกำหนดการใช้งาน</button><button onClick={() => setInfoModal("privacy")}>ความเป็นส่วนตัว</button><button onClick={() => setInfoModal("contact")}>ติดต่อผู้ดูแล</button></div><span className="footer-copy">© {new Date().getFullYear()} {theme.brandName}</span></div></footer>

    {cartOpen && <div className="modal-scrim" onClick={() => setCartOpen(false)}><section className="cart-drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-heading"><div><span className="section-eyebrow">YOUR CART</span><h2>ตะกร้าสินค้า <span>({totalCartItems} ชิ้น)</span></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="ปิดตะกร้า"><X size={19} /></button></div>{cart.length === 0 ? <div className="empty-cart"><span className="empty-cart-icon"><ShoppingBag size={24} /></span><b>ตะกร้ายังว่างอยู่เลย</b><p>ลองเลือกสินค้าที่ถูกใจใส่ตะกร้าไว้ก่อนได้นะ</p><button className="primary-button" onClick={() => setCartOpen(false)}>ไปเลือกสินค้า <ArrowRight size={15} /></button></div> : <><div className="cart-items">{cart.map((item) => <div className="cart-item" key={item.product.id}><ProductArtwork productId={item.product.id} tone={item.product.tone} size="thumb" imageUrl={item.product.imageUrl || undefined} icon={item.product.icon} /><div className="cart-item-info"><b>{item.product.title}</b><small>{item.product.type}</small><div className="cart-qty-inline"><button type="button" onClick={() => setCart((previous) => previous.map((line) => line.product.id === item.product.id ? { ...line, quantity: line.quantity - 1 } : line).filter((line) => line.quantity > 0))}><Minus size={11} /></button><span>{item.quantity}</span><button type="button" onClick={() => setCart((previous) => previous.map((line) => line.product.id === item.product.id ? { ...line, quantity: Math.min(line.product.stockMode === "unlimited" ? 20 : line.product.stock || 1, line.quantity + 1) } : line))}><Plus size={11} /></button></div></div><strong>{money(item.product.price * item.quantity)}</strong><button aria-label="ลบสินค้า" onClick={() => setCart((previous) => previous.filter((line) => line.product.id !== item.product.id))}><X size={15} /></button></div>)}</div><div className="cart-total-row"><span>ยอดรวมทั้งหมด</span><b>{money(totalCartPrice)}</b></div><p className="cart-note">ระบบจะเช็กสต็อกล่าสุดให้อีกครั้งก่อนชำระเงิน</p><button className="primary-button form-submit" onClick={() => { const first = cart[0]; if (!first) return; setCartOpen(false); openBuyModal(first.product, first.quantity); }}>ดำเนินการสั่งซื้อ <ArrowRight size={15} /></button></>}</section></div>}

    {quickViewProduct && <div className="checkout-scrim" onClick={() => setQuickViewProduct(null)}>
      <motion.div className="quickview-modal" initial={{ opacity: 0, scale: .96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="checkout-header">
          <div className="checkout-header-title">
            <span className="checkout-eyebrow">{quickViewProduct.category}</span>
            <h2>{quickViewProduct.title}</h2>
          </div>
          <button className="icon-button" onClick={() => setQuickViewProduct(null)} aria-label="ปิด"><X size={18} /></button>
        </div>
        <div className="quickview-body">
          <div className="quickview-art">
            <ProductArtwork productId={quickViewProduct.id} tone={quickViewProduct.tone} size="detail" imageUrl={quickViewProduct.imageUrl || undefined} icon={quickViewProduct.icon} />
          </div>
          <div className="quickview-info">
            <div className="quickview-price-row">
              <strong>{money(quickViewProduct.price)}</strong>
              {quickViewProduct.oldPrice && quickViewProduct.oldPrice > quickViewProduct.price && <del>{money(quickViewProduct.oldPrice)}</del>}
              <span className="quickview-stock-pill">{quickViewProduct.stockMode === "unlimited" ? "พร้อมส่ง" : `เหลือ ${quickViewProduct.stock ?? 0} ชิ้น`}</span>
            </div>
            <p className="quickview-desc">{quickViewProduct.description || "สินค้าดิจิทัลพร้อมส่งมอบจากร้าน"}</p>
            {quickViewProduct.highlights.length > 0 && (
              <ul className="quickview-highlights">
                {quickViewProduct.highlights.map((h) => <li key={h}><BadgeCheck size={14} /><span>{h}</span></li>)}
              </ul>
            )}
            <div className="quickview-actions">
              <div className="qty-control">
                <button type="button" disabled={quickViewQty <= 1} onClick={() => setQuickViewQty((q) => Math.max(1, q - 1))} aria-label="ลดจำนวน"><Minus size={14} /></button>
                <span>{quickViewQty}</span>
                <button type="button" disabled={quickViewQty >= (quickViewProduct.stockMode === "unlimited" ? 20 : Math.max(1, quickViewProduct.stock ?? 1))} onClick={() => setQuickViewQty((q) => q + 1)} aria-label="เพิ่มจำนวน"><Plus size={14} /></button>
              </div>
              <button type="button" className="outline-button" disabled={!isAvailable(quickViewProduct)} onClick={() => { addToCart(quickViewProduct, quickViewQty); setQuickViewProduct(null); }}>
                <ShoppingCart size={15} /> ใส่ตะกร้า
              </button>
              <button type="button" className="primary-button" disabled={!isAvailable(quickViewProduct)} onClick={() => openBuyModal(quickViewProduct, quickViewQty)}>
                สั่งซื้อเลย <ArrowRight size={15} />
              </button>
            </div>

            <div className="quickview-reviews-box">
              <div className="quickview-reviews-head">
                <strong><Star size={14} className="inline text-amber-500" fill="currentColor" /> รีวิวจากผู้ซื้อ ({(reviewsByProduct.get(quickViewProduct.id) || []).length})</strong>
              </div>
              {user && (
                <form className="quickview-review-form" onSubmit={(e) => void submitReview(e)}>
                  <div className="star-picker-row">
                    {[1, 2, 3, 4, 5].map((st) => (
                      <button key={st} type="button" onClick={() => setReviewRating(st)} className={`star-pick-btn ${st <= reviewRating ? "is-lit" : ""}`}>
                        <Star size={16} fill={st <= reviewRating ? "currentColor" : "none"} />
                      </button>
                    ))}
                    <span className="text-xs opacity-70">{reviewRating} / 5 ดาว</span>
                  </div>
                  <div className="quickview-review-input-row">
                    <input value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="เขียนรีวิวสินค้านี้..." maxLength={300} />
                    <button type="submit" className="primary-button compact" disabled={reviewBusy || !reviewComment.trim()}>
                      <Send size={13} /> {reviewBusy ? "ส่ง..." : "ส่งรีวิว"}
                    </button>
                  </div>
                </form>
              )}
              <div className="quickview-review-list">
                {(reviewsByProduct.get(quickViewProduct.id) || []).slice(0, 5).map((rv) => (
                  <div key={rv.id} className="quickview-review-item">
                    <div className="quickview-review-meta">
                      <b>{rv.buyerName}</b>
                      <span className="text-amber-500">{"★".repeat(rv.rating)}</span>
                    </div>
                    <p>{rv.comment}</p>
                  </div>
                ))}
                {(reviewsByProduct.get(quickViewProduct.id) || []).length === 0 && (
                  <div className="quickview-review-empty">ยังไม่มีรีวิวสำหรับสินค้านี้</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>}

    {activeMiniGame && <div className="checkout-scrim" onClick={() => { if (!spinBusy) setActiveMiniGame(null); }}>
      <motion.div className="order-detail-modal minigame-play-modal" initial={{ opacity: 0, scale: .96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="checkout-header">
          <div className="checkout-header-title">
            <span className="checkout-eyebrow">{miniGamesConfig.categoryName}</span>
            <h2>{activeMiniGame.title}</h2>
          </div>
          {!spinBusy && <button className="icon-button" onClick={() => setActiveMiniGame(null)} aria-label="ปิด"><X size={18} /></button>}
        </div>
        <div className="minigame-play-body">
          <p className="minigame-play-desc">{activeMiniGame.description || "สุ่มรับของรางวัลพิเศษจากทางร้าน"}</p>
          {user && <div className="minigame-freespin-pill"><Ticket size={14} /> สิทธิ์สุ่มฟรีของคุณ: <b>{freeSpins} ครั้ง</b></div>}
          {conveyorCards.length > 0 && (
            <div className="conveyor-stage" aria-label="รางเลื่อนสุ่มรางวัล">
              <div className="conveyor-needle" aria-hidden="true" />
              <div
                className="conveyor-strip"
                style={{
                  transform: `translate3d(${conveyorOffset}px, 0, 0)`,
                  transition: conveyorAnimate ? "transform 3400ms cubic-bezier(0.12, 0.86, 0.16, 1)" : "none",
                }}
              >
                {conveyorCards.map((card, cIdx) => (
                  <div className="conveyor-card" key={`${card.id}-${cIdx}`}>
                    <div className="conveyor-card-thumb">
                      {card.imageUrl ? (
                        <img src={card.imageUrl} alt={card.label} />
                      ) : (
                        <span className="conveyor-card-icon"><Gift size={24} /></span>
                      )}
                    </div>
                    <span className="conveyor-card-title">{card.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="minigame-prize-board">
            <b>ของรางวัลในกล่องนี้ ({activeMiniGame.prizes.length} รายการ)</b>
            <ul className="minigame-prize-grid">
              {activeMiniGame.prizes.map((p, idx) => (
                <li key={p.id} className={rollingIndex === idx ? "is-rolling-hit" : ""}>
                  <div className="minigame-prize-item-left">
                    {p.imageUrl ? <img src={p.imageUrl} alt={p.label} className="minigame-prize-thumb" /> : <span className="minigame-prize-thumb-ph"><Gift size={14} /></span>}
                    <span>{p.label}</span>
                  </div>
                  <span className="minigame-prize-tag"><Sparkles size={12} /> ลุ้นรับ</span>
                </li>
              ))}
            </ul>
          </div>
          <button type="button" className="primary-button form-submit" disabled={spinBusy || activeMiniGame.prizes.length === 0} onClick={() => void playMiniGame(activeMiniGame)}>
            {spinBusy ? "กำลังสุ่มรางวัล…" : freeSpins > 0 ? "ใช้สิทธิ์สุ่มฟรีเลย (1 ครั้ง)" : activeMiniGame.price > 0 ? `สุ่มรางวัล (${money(activeMiniGame.price)})` : "กดสุ่มรางวัลฟรี"} <Gift size={16} />
          </button>
        </div>
      </motion.div>
    </div>}

    {gameResult && <div className="checkout-scrim" onClick={() => setGameResult(null)}>
      <motion.div className="order-detail-modal minigame-popup-modal" initial={{ opacity: 0, scale: 0.9, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="checkout-header">
          <div className="checkout-header-title">
            <span className="checkout-eyebrow">ผลการสุ่มรางวัล</span>
            <h2>ยินดีด้วย! คุณได้รับรางวัล</h2>
          </div>
          <button className="icon-button" onClick={() => setGameResult(null)} aria-label="ปิด"><X size={18} /></button>
        </div>
        <div className="minigame-popup-body">
          {gameResult.prize.imageUrl ? (
            <img src={gameResult.prize.imageUrl} alt={gameResult.prize.label} className="minigame-popup-img" />
          ) : (
            <div className="minigame-popup-icon"><Sparkles size={34} /></div>
          )}
          <h3>{gameResult.prize.label}</h3>
          {gameResult.prize.rewardNote && <p className="minigame-popup-note">{gameResult.prize.rewardNote}</p>}
          {gameResult.deliveredItem && (
            <div className="minigame-delivered-box">
              <div className="minigame-delivered-head">
                <b>ข้อมูลรางวัลที่ได้รับ</b>
                <button type="button" onClick={() => void copyText(gameResult.deliveredItem!)}><Copy size={13} /> คัดลอก</button>
              </div>
              <pre>{gameResult.deliveredItem}</pre>
            </div>
          )}
          <button type="button" className="primary-button form-submit" onClick={() => setGameResult(null)}>ตกลง</button>
        </div>
      </motion.div>
    </div>}

    {infoModal && <div className="checkout-scrim" onClick={() => setInfoModal(null)}>
      <motion.div className="order-detail-modal" initial={{ opacity: 0, scale: .96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()}>
        <div className="checkout-header">
          <div className="checkout-header-title">
            <span className="checkout-eyebrow">{theme.brandName.toUpperCase()} DIGITAL STORE</span>
            <h2>{infoModal === "terms" ? "ข้อกำหนดการใช้งาน" : infoModal === "privacy" ? "นโยบายความเป็นส่วนตัว" : "ติดต่อผู้ดูแลร้าน"}</h2>
          </div>
          <button className="icon-button" onClick={() => setInfoModal(null)} aria-label="ปิด"><X size={18} /></button>
        </div>
        <div className="info-modal-body">
          {infoModal === "terms" && (
            <div className="info-copy-list">
              <p>1. กรุณาตรวจสอบรายละเอียดสินค้าและข้อมูลบัญชีปลายทางให้ถูกต้องก่อนกดยืนยันสั่งซื้อ</p>
              <p>2. ยอดเงินในกระเป๋าเงินใช้สำหรับสั่งซื้อสินค้าภายในร้านเท่านั้น ไม่สามารถแลกคืนเป็นเงินสดได้</p>
              <p>3. หากพบปัญหาการรับสินค้าหรือสถานะออเดอร์ล่าช้า สามารถติดต่อแอดมินพร้อมแจ้งเลขออเดอร์ได้ทันที</p>
            </div>
          )}
          {infoModal === "privacy" && (
            <div className="info-copy-list">
              <p>1. ร้านค้าเก็บเฉพาะอีเมล ชื่อที่แสดง และประวัติคำสั่งซื้อที่จำเป็นต่อการส่งมอบสินค้าและดูแลหลังการขาย</p>
              <p>2. ข้อมูลรหัสผ่านและเซสชันของคุณถูกเข้ารหัสอย่างปลอดภัย ไม่มีการเปิดเผยให้บุคคลภายนอก</p>
              <p>3. ลิงก์ซองของขวัญ TrueMoney จะถูกตรวจสอบเพียงครั้งเดียวและไม่ถูกนำไปเปิดเผยต่อผู้อื่น</p>
            </div>
          )}
          {infoModal === "contact" && (
            <div className="contact-channel-list">
              {storeContact.line && <div className="contact-row"><MessageCircle size={16} /><div><b>LINE</b><span>{storeContact.line}</span></div></div>}
              {storeContact.discord && <div className="contact-row"><Headphones size={16} /><div><b>Discord</b><span>{storeContact.discord}</span></div></div>}
              {storeContact.facebook && <div className="contact-row"><Sparkles size={16} /><div><b>Facebook</b><span>{storeContact.facebook}</span></div></div>}
              {storeContact.email && <div className="contact-row"><Mail size={16} /><div><b>อีเมล</b><span>{storeContact.email}</span></div></div>}
              {!storeContact.line && !storeContact.discord && !storeContact.facebook && !storeContact.email && (
                <p className="info-empty-contact">ยังไม่ได้ตั้งค่าช่องทางติดต่อในหน้าหลังบ้าน</p>
              )}
              {storeContact.note && <div className="fulfillment-note"><b>เวลาทำการ / หมายเหตุ</b><p>{storeContact.note}</p></div>}
            </div>
          )}
          <button className="primary-button form-submit" onClick={() => setInfoModal(null)}>เข้าใจแล้ว</button>
        </div>
      </motion.div>
    </div>}

    {promoPopupOpen && allPopupSlides.length > 0 && (
      <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setPromoPopupOpen(false)}>
        <div className="modal-card promo-popup-card" onClick={(e) => e.stopPropagation()}>
          <div className="promo-popup-media-wrap">
            <span className="promo-popup-counter">
              {String(popupSlideIdx + 1).padStart(2, "0")} / {String(allPopupSlides.length).padStart(2, "0")}
            </span>
            <button type="button" className="promo-popup-close-pill" onClick={() => setPromoPopupOpen(false)} aria-label="ปิด">
              <X size={16} />
            </button>
            <img src={allPopupSlides[popupSlideIdx % allPopupSlides.length]} alt="ประกาศจากทางร้าน" className="promo-popup-img-1x1" />
            {allPopupSlides.length > 1 && (
              <>
                <button
                  type="button"
                  className="promo-slide-nav prev"
                  onClick={() => setPopupSlideIdx((prev) => (prev - 1 + allPopupSlides.length) % allPopupSlides.length)}
                  aria-label="ภาพก่อนหน้า"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="promo-slide-nav next"
                  onClick={() => setPopupSlideIdx((prev) => (prev + 1) % allPopupSlides.length)}
                  aria-label="ภาพถัดไป"
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}
          </div>
          <div className="promo-popup-footer">
            <label className="promo-mute-check">
              <input
                type="checkbox"
                onChange={(e) => {
                  try {
                    if (e.target.checked) {
                      window.localStorage.setItem("bluearc_popup_mute_until", String(Date.now() + 3600000));
                    } else {
                      window.localStorage.removeItem("bluearc_popup_mute_until");
                    }
                  } catch {
                    undefined;
                  }
                }}
              />
              <span>ไม่แสดงอีกใน 1 ชั่วโมง</span>
            </label>
            <button type="button" className="primary-button promo-ok-btn" onClick={() => setPromoPopupOpen(false)}>
              รับทราบ
            </button>
          </div>
        </div>
      </div>
    )}

    {view === "store" && theme.showRecentPurchases !== false && !recentClosed && storePulse.recentPurchases.length > 0 && (
      <div className="recent-purchase-float" role="status">
        <div className="recent-purchase-head">
          <span className="recent-dot" />
          <strong>ซื้อล่าสุด</strong>
          <span className="recent-count">{storePulse.recentPurchases.length}</span>
          <button type="button" className="recent-close-btn" onClick={() => setRecentClosed(true)} aria-label="ปิด">
            <X size={13} />
          </button>
        </div>
        {(() => {
          const item = storePulse.recentPurchases[recentIdx % storePulse.recentPurchases.length];
          return (
            <div className="recent-purchase-body">
              <span className="recent-purchase-icon"><PackageCheck size={18} /></span>
              <div className="recent-purchase-copy">
                <b>{item.title}</b>
                <small>{item.buyer} · ซื้อ {item.quantity} ชิ้น</small>
              </div>
            </div>
          );
        })()}
      </div>
    )}

    <OrderCheckoutModal product={checkoutProduct} initialQuantity={checkoutQty} walletBalance={walletBalance} isAuthenticated={Boolean(user)} personalDiscount={personalDiscount} onRequestLogin={() => setLocation("/login")} onRequestTopUp={() => { setCheckoutProduct(null); switchView("wallet"); }} onClose={() => setCheckoutProduct(null)} onOrderCreated={onOrderCreated} onViewOrders={() => switchView("orders")} />

    {selectedOrder && <div className="checkout-scrim" onClick={() => setSelectedOrder(null)}><motion.div className="order-detail-modal" initial={{ opacity: 0, scale: .95, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} onClick={(event) => event.stopPropagation()}><div className="checkout-header"><div className="checkout-header-title"><span className="checkout-eyebrow">รายละเอียดคำสั่งซื้อ</span><h2>#{selectedOrder.orderNumber}</h2></div><button className="icon-button" onClick={() => setSelectedOrder(null)} aria-label="ปิด"><X size={18} /></button></div><div className="order-detail-body">{selectedOrder.items.map((item, index) => <div className="order-detail-line" key={`${selectedOrder.id}-${index}`}><span><b>{item.title}</b><small>จำนวน {item.quantity} · {money(item.unitPrice)} / ชิ้น</small></span><strong>{money(item.unitPrice * item.quantity)}</strong></div>)}<div className="order-detail-meta"><div><span>วันที่สั่งซื้อ</span><b>{dateTime(selectedOrder.createdAt)}</b></div><div><span>ชำระผ่าน</span><b>{selectedOrder.paymentMethod || "BlueArc Wallet"}</b></div><div><span>สถานะ</span><b>{statusLabel(selectedOrder.status)}</b></div></div>{selectedOrder.fulfillmentNote && <div className="fulfillment-note"><b>สินค้า / ข้อความที่ได้รับ</b><pre className="fulfillment-code-box">{selectedOrder.fulfillmentNote}</pre></div>}
      {(() => {
        const orderTickets = tickets.filter((t) => t.orderId === selectedOrder.id);
        return (
          <div className="order-claim-section">
            {orderTickets.map((t) => (
              <div key={t.id} className="order-ticket-card">
                <div className="order-ticket-head">
                  <b><MessageSquareWarning size={14} className="inline" /> {t.subject}</b>
                  <span className={`ba-ticket-status is-${t.status}`}>
                    {t.status === "open" ? "รอตรวจสอบ" : t.status === "investigating" ? "กำลังตรวจสอบ" : t.status === "resolved" ? "เคลมสำเร็จ" : "ปฏิเสธ"}
                  </span>
                </div>
                <p className="order-ticket-msg">{t.message}</p>
                {t.adminReply && <div className="order-ticket-reply"><b>แอดมินตอบกลับ:</b> {t.adminReply}</div>}
                {t.replacementCode && (
                  <div className="order-ticket-code">
                    <b>โค้ดชดเชยที่ได้รับ:</b>
                    <code>{t.replacementCode}</code>
                    <button type="button" className="outline-button compact" onClick={() => { void navigator.clipboard?.writeText(t.replacementCode); notify("คัดลอกโค้ดชดเชยแล้ว"); }}>
                      <Copy size={12} /> คัดลอก
                    </button>
                  </div>
                )}
              </div>
            ))}
            {!claimOpen ? (
              <button type="button" className="outline-button form-submit" onClick={() => setClaimOpen(true)}>
                <MessageSquareWarning size={15} /> แจ้งเคลม / ปัญหาออเดอร์นี้
              </button>
            ) : (
              <form className="order-claim-form" onSubmit={(e) => void submitClaimTicket(e)}>
                <label className="field-label">
                  หัวข้อปัญหา
                  <select value={claimSubject} onChange={(e) => setClaimSubject(e.target.value)}>
                    <option value="โค้ดใช้งานไม่ได้ / มีปัญหา">โค้ดใช้งานไม่ได้ / มีปัญหา</option>
                    <option value="รหัสผ่านไม่ถูกต้อง">รหัสผ่านไม่ถูกต้อง</option>
                    <option value="ไม่ได้รับสินค้า / ส่งไม่ครบ">ไม่ได้รับสินค้า / ส่งไม่ครบ</option>
                    <option value="ปัญหาอื่นๆ">ปัญหาอื่นๆ</option>
                  </select>
                </label>
                <label className="field-label">
                  รายละเอียดเพิ่มเติม
                  <textarea rows={3} required value={claimMessage} onChange={(e) => setClaimMessage(e.target.value)} placeholder="อธิบายปัญหาที่พบเพื่อให้แอดมินตรวจสอบได้ไวขึ้น..." />
                </label>
                <div className="order-claim-actions">
                  <button type="button" className="outline-button" onClick={() => setClaimOpen(false)}>ยกเลิก</button>
                  <button type="submit" className="primary-button" disabled={claimBusy || !claimMessage.trim()}>
                    <Send size={14} /> {claimBusy ? "กำลังส่ง..." : "ส่งแจ้งเคลม"}
                  </button>
                </div>
              </form>
            )}
          </div>
        );
      })()}
      <button className="primary-button form-submit" onClick={() => { setSelectedOrder(null); setClaimOpen(false); }}>ปิดหน้าต่าง</button></div></motion.div></div>}
  </div>;
}
