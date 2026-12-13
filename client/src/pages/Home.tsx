import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownLeft, ArrowRight, BadgeCheck, Check, ChevronDown, CircleHelp, Clock3,
  Flame, Gamepad2, Gift, Headphones, LockKeyhole, Menu, Minus, PackageCheck,
  Plus, Search, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star,
  Volume2, VolumeX, Wallet, X, Zap,
} from "lucide-react";
import { MiniGamesSection } from "@/components/MiniGamesSection";
import { OrderCheckoutModal } from "@/components/OrderCheckoutModal";
import { ProductArtwork } from "@/components/ProductArtwork";
import { bluearcApi, BlueArcApiError, type BlueArcCategory, type BlueArcOrder, type BlueArcUser, type StoreCatalog, type WalletView } from "@/lib/bluearc-api";
import { defaultMiniGameSettings } from "@/lib/arcade-settings";
import { sound } from "@/lib/sound";
import type { CartItem, Product, View } from "@/types/store";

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
    pending: "รอชำระเงิน", paid: "ชำระแล้ว", processing: "รอดำเนินการ", completed: "ดำเนินการเสร็จแล้ว",
    failed: "ไม่สำเร็จ", cancelled: "ยกเลิก", refunded: "คืนเงินแล้ว",
  };
  return labels[status] || "กำลังตรวจสอบ";
}

function Brand() {
  return <span className="brand-lockup"><span className="brand-symbol"><span /></span><span>Blue<span className="brand-blue">Arc</span></span></span>;
}

function AuthModal({ mode, onClose, onSwitch, onAuthenticated, notify }: {
  mode: "login" | "signup";
  onClose: () => void;
  onSwitch: (mode: "login" | "signup") => void;
  onAuthenticated: (user: BlueArcUser, isAdmin: boolean) => void;
  notify: (message: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        const result = await bluearcApi.signUp(email.trim(), password, displayName.trim());
        if (result.user) {
          onAuthenticated(result.user, false);
          onClose();
          notify("สร้างบัญชี BlueArc แล้ว");
        } else {
          setError(result.message || "สมัครสมาชิกแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ");
        }
      } else {
        const result = await bluearcApi.signIn(email.trim(), password);
        onAuthenticated(result.user, result.isAdmin);
        onClose();
        notify("เข้าสู่ระบบแล้ว");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ไม่สามารถเข้าสู่ระบบได้");
    } finally {
      setBusy(false);
    }
  };

  return <div className="auth-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" initial={{ opacity: 0, y: 16, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
      <button className="icon-button auth-close" onClick={onClose} aria-label="ปิด"><X size={18} /></button>
      <span className="auth-icon"><LockKeyhole size={21} /></span>
      <span className="section-eyebrow">BLUEARC ACCOUNT</span>
      <h2 id="auth-title">{mode === "login" ? "เข้าสู่ระบบสมาชิก" : "สร้างบัญชีสมาชิก"}</h2>
      <p>บัญชีและประวัติ Wallet จะผูกกับ Supabase Auth ของคุณ</p>
      <form onSubmit={submit}>
        {mode === "signup" && <label className="field-label">ชื่อที่แสดง<input required maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" /></label>}
        <label className="field-label">อีเมล<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label className="field-label">รหัสผ่าน<input required type="password" minLength={8} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="primary-button form-submit" disabled={busy}>{busy ? "กำลังตรวจสอบ…" : mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"} <ArrowRight size={16} /></button>
      </form>
      <button className="auth-switch" onClick={() => onSwitch(mode === "login" ? "signup" : "login")}>
        {mode === "login" ? "ยังไม่มีบัญชี? สมัครสมาชิก" : "มีบัญชีอยู่แล้ว? เข้าสู่ระบบ"}
      </button>
    </motion.section>
  </div>;
}

function OrderProductLabel({ order }: { order: BlueArcOrder }) {
  const item = order.items?.[0];
  return <div className="order-product-cell"><span className="order-product-icon">{item?.sku?.slice(0, 1) || "◆"}</span><div><b>{item?.title || "สินค้าในคำสั่งซื้อ"}</b><small>{item ? `จำนวน ${item.quantity}` : order.fulfillmentNote || "รอผู้ดูแลดำเนินการ"}</small></div></div>;
}

export default function Home() {
  const [view, setView] = useState<View>("store");
  const [category, setCategory] = useState("ทั้งหมด");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [notice, setNotice] = useState("");
  const [catalog, setCatalog] = useState<StoreCatalog>({ categories: [], products: [], media: {} });
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [user, setUser] = useState<BlueArcUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [orders, setOrders] = useState<BlueArcOrder[]>([]);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [accountRefresh, setAccountRefresh] = useState(0);
  const [authMode, setAuthMode] = useState<"login" | "signup" | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<BlueArcOrder | null>(null);
  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);
  const [checkoutQty, setCheckoutQty] = useState(1);
  const [giftLink, setGiftLink] = useState("");
  const [topupBusy, setTopupBusy] = useState(false);
  const [topupMessage, setTopupMessage] = useState("");
  const [topupTone, setTopupTone] = useState<"success" | "warning" | "error" | "">("");
  const [orderFilter, setOrderFilter] = useState<"all" | "processing" | "completed">("all");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const notify = (message: string) => setNotice(message);

  useEffect(() => {
    let alive = true;
    setCatalogLoading(true);
    Promise.all([bluearcApi.getCatalog(), bluearcApi.getMe()]).then(([nextCatalog, account]) => {
      if (!alive) return;
      setCatalog(nextCatalog);
      setUser(account.user);
      setIsAdmin(account.isAdmin);
      setCatalogError("");
    }).catch((error: unknown) => {
      if (!alive) return;
      setCatalogError(error instanceof Error ? error.message : "เชื่อมต่อระบบร้านค้าไม่สำเร็จ");
    }).finally(() => { if (alive) setCatalogLoading(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    if (!user) {
      setWallet(null);
      setOrders([]);
      setAccountLoading(false);
      setAccountError("");
      return () => { alive = false; };
    }
    setAccountLoading(true);
    setAccountError("");
    Promise.all([bluearcApi.getWallet(), bluearcApi.getOrders()]).then(([nextWallet, nextOrders]) => {
      if (!alive) return;
      setWallet(nextWallet);
      setOrders(nextOrders);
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
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const refreshCatalog = async () => {
    const next = await bluearcApi.getCatalog();
    setCatalog(next);
    setCatalogError("");
  };
  const refreshAccount = () => setAccountRefresh((value) => value + 1);

  const toggleSound = () => {
    const next = !soundOn;
    sound.enabled = next;
    setSoundOn(next);
    if (next) sound.playClick();
  };

  const products = useMemo<Product[]>(() => catalog.products.map((product) => ({
    ...product,
    category: product.category || "ไม่มีหมวดหมู่",
    categoryId: product.categoryId || null,
    oldPrice: product.oldPrice ?? null,
    stock: product.stock ?? null,
    badge: product.badge || null,
    imageUrl: product.imageUrl || null,
    highlights: Array.isArray(product.highlights) ? product.highlights : [],
    sold: "",
    rating: "",
    deliverySpeed: product.deliverySpeed || "รอดำเนินการ",
  })), [catalog.products]);
  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "ทั้งหมด" || product.category === category;
    const matchesSearch = `${product.title} ${product.type} ${product.category}`.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  }), [category, products, search]);
  const displayedOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    if (orderFilter === "completed") return orders.filter((order) => order.status === "completed");
    return orders.filter((order) => !["completed", "failed", "cancelled", "refunded"].includes(order.status));
  }, [orders, orderFilter]);
  const walletBalance = wallet?.balance ?? null;
  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartPrice = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const featuredProduct = products.find((product) => product.isFeatured && isAvailable(product)) || products.find(isAvailable);
  const categoryNames = ["ทั้งหมด", ...catalog.categories.filter((item) => item.isActive !== false).map((item) => item.name)];
  const selectedCategory = category === "ทั้งหมด" ? null : catalog.categories.find((item) => item.isActive !== false && item.name === category) || null;

  const switchView = (next: View) => {
    sound.playClick();
    setView(next);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const addToCart = (product: Product) => {
    if (!isAvailable(product)) {
      notify(product.productType === "digital" ? "สินค้านี้หมดสต็อกแล้ว" : "สินค้าประเภทนี้ยังไม่เปิดขายจนกว่าจะเชื่อมต่อผู้ให้บริการ");
      return;
    }
    sound.playClick();
    setCart((previous) => {
      const existing = previous.find((item) => item.product.id === product.id);
      if (!existing) return [...previous, { product, quantity: 1 }];
      const limit = product.stockMode === "unlimited" ? 20 : Math.min(20, product.stock || 0);
      return previous.map((item) => item.product.id === product.id ? { ...item, quantity: Math.min(limit, item.quantity + 1) } : item);
    });
    notify(`เพิ่ม ${product.title} ลงตะกร้าแล้ว`);
  };

  const openBuyModal = (product: Product, quantity = 1) => {
    if (!isAvailable(product)) {
      notify(product.productType === "digital" ? "สินค้านี้หมดสต็อกแล้ว" : "ยังไม่มีผู้ให้บริการเติมเกม/จัดส่งสำหรับสินค้านี้");
      return;
    }
    if (cartOpen && cart.length > 1) notify(`ระบบสั่งซื้อทีละสินค้า: กำลังเลือก ${product.title} รายการอื่นยังไม่ถูกสั่งซื้อ`);
    sound.playClick();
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
    notify(`บันทึกคำสั่งซื้อ ${order.orderNumber || order.id} แล้ว · สถานะ ${statusLabel(order.status)}`);
  };

  const submitGift = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) { setAuthMode("login"); return; }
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
        setTopupMessage(`ผู้ให้บริการยืนยัน ${money(result.amount)} แล้ว · Wallet บันทึกสำเร็จ`);
        sound.playSuccess();
        setGiftLink("");
        refreshAccount();
      } else if (result.status === "unknown") {
        setTopupTone("warning");
        setTopupMessage(result.message || "ยังยืนยันผลกับผู้ให้บริการไม่ได้ จึงยังไม่เพิ่มเครดิตและจะไม่ส่งซองซ้ำอัตโนมัติ");
      } else {
        setTopupTone("warning");
        setTopupMessage(result.message || "กำลังบันทึกผลที่ผู้ให้บริการยืนยัน ระบบจะไม่ส่งซองซ้ำ");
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
        setTopupMessage(error instanceof Error ? error.message : "ทำรายการไม่สำเร็จ");
      }
    } finally {
      setTopupBusy(false);
    }
  };

  const handleAuth = (authenticatedUser: BlueArcUser, admin: boolean) => {
    setUser(authenticatedUser);
    setIsAdmin(admin);
  };

  const signOut = async () => {
    try {
      await bluearcApi.signOut();
      setUser(null);
      setIsAdmin(false);
      setWallet(null);
      setOrders([]);
      notify("ออกจากระบบแล้ว");
    } catch (error) {
      notify(error instanceof Error ? error.message : "ออกจากระบบไม่สำเร็จ");
    }
  };

  return <div className="store-app">
    <div className="topline">
      <span><Sparkles size={13} /> BlueArc Digital Store</span>
      <span className="topline-message">ข้อมูลสินค้าและสถานะคำสั่งซื้อจากระบบจริง · ไม่แสดงรายการตัวอย่าง</span>
      <span className="live-status-pill"><span style={catalogError ? { background: "#ef4444" } : catalogLoading ? { background: "#f59e0b" } : undefined} /> {catalogError ? "API ยังไม่พร้อม" : catalogLoading ? "กำลังเชื่อมต่อ" : "โหลดข้อมูล API แล้ว"}</span>
    </div>

    <header className="store-header"><div className="header-inner">
      <Link href="/" className="brand-link" onClick={() => switchView("store")}><Brand /></Link>
      <nav className={`main-nav ${mobileMenu ? "nav-open" : ""}`} aria-label="เมนูหลัก">
        <button className={view === "store" ? "nav-item active" : "nav-item"} onClick={() => switchView("store")}>หน้าร้าน</button>
        <button className={view === "game-topup" ? "nav-item active" : "nav-item"} onClick={() => switchView("game-topup")}>เติมเกม</button>
        <button className={view === "wallet" ? "nav-item active" : "nav-item"} onClick={() => switchView("wallet")}>กระเป๋าเงิน</button>
        <button className={view === "mini-games" ? "nav-item active" : "nav-item"} onClick={() => switchView("mini-games")}>มินิเกม</button>
        <button className={view === "orders" ? "nav-item active" : "nav-item"} onClick={() => switchView("orders")}>คำสั่งซื้อ</button>
      </nav>
      <div className="header-actions">
        <button className="icon-button sound-toggle-btn" onClick={toggleSound} aria-label={soundOn ? "ปิดเสียงเอฟเฟกต์" : "เปิดเสียงเอฟเฟกต์"}>{soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
        {user ? <button className="balance-pill" onClick={() => switchView("wallet")}><Wallet size={16} /><span>{accountLoading ? "…" : walletBalance === null ? "Wallet ไม่พร้อม" : money(walletBalance)}</span></button> : <button className="balance-pill" onClick={() => setAuthMode("login")}><Wallet size={16} /><span>เข้าสู่ระบบ</span></button>}
        <button className="icon-button cart-button" aria-label="เปิดตะกร้า" onClick={() => setCartOpen(true)}><ShoppingCart size={19} /><span>{totalCartItems}</span></button>
        {isAdmin ? <Link href="/admin" className="admin-link"><span className="admin-avatar">A</span><span>หลังบ้าน</span><ChevronDown size={14} /></Link> : user ? <button className="auth-user-button" onClick={() => void signOut()} title="ออกจากระบบ">{user.displayName || user.email} · ออกจากระบบ</button> : <button className="admin-link auth-login-link" onClick={() => setAuthMode("login")}>เข้าสู่ระบบ</button>}
        <button className="icon-button menu-button" aria-label="เปิดเมนู" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={21} /> : <Menu size={21} />}</button>
      </div>
    </div></header>

    <AnimatePresence>{notice && <motion.div className="toast-note" role="status" initial={{ opacity: 0, y: -10, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: .96 }}><BadgeCheck size={17} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="ปิดข้อความ"><X size={16} /></button></motion.div>}</AnimatePresence>

    <main className="content-width main-content">
      {catalogError && <div className="api-error-banner" role="alert"><CircleHelp size={17} /><span>{catalogError} · หน้าร้านจะแสดงเฉพาะข้อมูลที่ดึงได้จากระบบจริง</span><button onClick={() => { setCatalogLoading(true); void refreshCatalog().catch((error) => setCatalogError(error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ")).finally(() => setCatalogLoading(false)); }}>ลองอีกครั้ง</button></div>}
      {accountError && user && <div className="api-error-banner" role="alert"><CircleHelp size={17} /><span>ยังยืนยันยอด Wallet และคำสั่งซื้อจากระบบไม่ได้: {accountError}</span><button onClick={refreshAccount}>ลองอีกครั้ง</button></div>}
      {view === "store" && <>
        <section className="hero-panel">
          <div className="hero-copy"><span className="hero-kicker"><span className="kicker-line" /> BLUEARC DIGITAL STORE</span><h1>เลือกสินค้า<br /><span>สั่งซื้ออย่างมั่นใจ</span></h1><p>แค็ตตาล็อก ราคา และสต็อกอ่านจากระบบร้านค้าโดยตรง<br className="desktop-break" /> คำสั่งซื้อและ Wallet จะบันทึกเมื่อ backend ยืนยันเท่านั้น</p><div className="hero-actions"><button className="primary-button" onClick={() => document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" })}>เลือกดูสินค้า <ArrowRight size={17} /></button><button className="hero-secondary" onClick={() => switchView("wallet")}>เติม Wallet ด้วย TrueMoney <Gift size={16} /></button></div><div className="hero-trust"><span><ShieldCheck size={15} /> ชำระผ่าน Wallet</span><span><PackageCheck size={15} /> ติดตามสถานะจริง</span><span><Headphones size={15} /> จัดการโดยผู้ดูแล</span></div></div>
          <div className="hero-art"><div className="hero-art-glow" />{featuredProduct ? <motion.button type="button" className="hero-floating-card" whileHover={{ y: -4, scale: 1.02 }} whileTap={{ scale: .98 }} onClick={() => openBuyModal(featuredProduct)}><span className="floating-card-icon"><Flame size={19} /></span><span><b>{featuredProduct.title}</b><small>{money(featuredProduct.price)} · {featuredProduct.stockMode === "unlimited" ? "พร้อมจำหน่าย" : `คงเหลือ ${featuredProduct.stock ?? 0}`}</small></span><span className="floating-arrow"><ArrowRight size={16} /></span></motion.button> : <div className="hero-floating-card hero-empty-card"><span className="floating-card-icon"><ShoppingBag size={19} /></span><span><b>ยังไม่มีสินค้าที่เปิดขาย</b><small>แค็ตตาล็อกจะแสดงเมื่อผู้ดูแลเพิ่มสินค้า</small></span></div>}</div>
          <div className="hero-index"><span>BLUEARC</span><span className="hero-index-line" /><span>STORE</span></div>
        </section>

        <section className="quick-services" aria-label="บริการร้าน">
          <button onClick={() => switchView("game-topup")} className="service-card"><span className="service-icon service-cyan"><Gamepad2 size={20} /></span><span><b>เติมเกม</b><small>ยังไม่เปิดจนกว่าจะมี provider</small></span><ArrowRight size={16} className="service-arrow" /></button>
          <button onClick={() => switchView("wallet")} className="service-card"><span className="service-icon service-purple"><Gift size={20} /></span><span><b>เติม Wallet</b><small>TrueMoney Gift API</small></span><ArrowRight size={16} className="service-arrow" /></button>
          <button onClick={() => switchView("orders")} className="service-card"><span className="service-icon service-green"><PackageCheck size={20} /></span><span><b>คำสั่งซื้อ</b><small>ดูสถานะที่บันทึกจากระบบ</small></span><ArrowRight size={16} className="service-arrow" /></button>
        </section>

        <section className="section-block product-section" id="catalog">
          <div className="section-heading"><div><span className="section-eyebrow">LIVE CATALOG</span><h2>สินค้าในร้าน <span className="heading-dot">.</span></h2><p>แสดงเฉพาะสินค้าที่ดึงได้จาก Supabase ไม่มีรายการตัวอย่าง</p></div><button className="text-link" onClick={() => { setCategory("ทั้งหมด"); setSearch(""); }}>ล้างตัวกรอง <ArrowRight size={15} /></button></div>
          <div className="filter-row"><div className="category-tabs">{categoryNames.map((name) => <button key={name} className={category === name ? "category-chip selected" : "category-chip"} onClick={() => setCategory(name)}>{name}</button>)}</div><label className="search-box"><Search size={16} /><input ref={searchInputRef} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ค้นหาสินค้า..." /></label></div>
          {selectedCategory?.bannerUrl && <div className="category-banner" role="group" aria-label={`แบนเนอร์หมวดหมู่ ${selectedCategory.name}`}><img src={selectedCategory.bannerUrl} alt="" aria-hidden="true" loading="lazy" /><div className="category-banner-copy"><span>หมวดหมู่สินค้า</span><h3>{selectedCategory.name}</h3>{selectedCategory.description && <p>{selectedCategory.description}</p>}</div></div>}
          {catalogLoading ? <div className="empty-state"><span className="loading-indicator" /><b>กำลังโหลดแค็ตตาล็อกจากระบบ…</b></div> : <div className="product-grid">{visibleProducts.map((product) => {
            const available = isAvailable(product);
            const unsupported = product.productType !== "digital";
            return <motion.article className="product-card" key={product.id} whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 320, damping: 24 }}>
              <div className="product-card-clickable" onClick={() => available && openBuyModal(product)} role={available ? "button" : undefined} tabIndex={available ? 0 : undefined} onKeyDown={(event) => { if (available && event.key === "Enter") openBuyModal(product); }}>
                <div className={`product-art ${product.tone}`}><ProductArtwork productId={product.id} tone={product.tone} size="card" imageUrl={product.imageUrl || undefined} icon={product.icon} />{product.badge && <span className="product-badge">{product.badge}</span>}{discountFor(product) > 0 && <span className="product-discount-chip">ลด {discountFor(product)}%</span>}{!available && <span className="product-out-of-stock-chip">{unsupported ? "ยังไม่เปิดขาย" : "หมดสต็อก"}</span>}<span className="product-speed-pill"><ShieldCheck size={11} /> ตรวจสอบก่อนส่งมอบ</span></div>
                <div className="product-info-top"><span className="product-type">{product.category} <span className="type-dot">·</span> {product.type}</span><h3>{product.title}</h3><p>{product.description || ""}</p></div>
              </div>
              <div className="product-info-bottom"><div className="product-bottom"><div><strong>{money(product.price)}</strong>{product.oldPrice && product.oldPrice > product.price && <del>{money(product.oldPrice)}</del>}</div></div><div className="product-action-row"><button className="buy-now-button" disabled={!available} onClick={() => openBuyModal(product)}>{available ? <>สั่งซื้อเลย <ArrowRight size={14} /></> : unsupported ? "ผู้ให้บริการยังไม่เชื่อม" : "หมดสต็อก"}</button><button className="add-button" disabled={!available} aria-label={`เพิ่ม ${product.title} ลงตะกร้า`} onClick={() => addToCart(product)}><Plus size={17} /></button></div></div>
            </motion.article>;
          })}</div>}
          {!catalogLoading && visibleProducts.length === 0 && <div className="empty-state"><Search size={24} /><b>{products.length === 0 ? "ยังไม่มีสินค้าในแค็ตตาล็อก" : `ไม่พบสินค้าที่ตรงกับ “${search}”`}</b><span>{products.length === 0 ? "ผู้ดูแลสามารถเพิ่มหมวดหมู่และสินค้าจริงได้จากหน้า Admin" : "ลองเปลี่ยนคำค้นหาหรือหมวดหมู่"}</span>{isAdmin && products.length === 0 && <Link href="/admin" className="primary-button">ไปหน้า Admin <ArrowRight size={15} /></Link>}</div>}
        </section>

        <section className="promo-strip"><div className="promo-icon"><Gamepad2 size={24} /></div><div><span>ARCADE MODE</span><h3>มินิเกมเพื่อความบันเทิง</h3><p>มีแอนิเมชันและผลจำลองบนอุปกรณ์นี้เท่านั้น ไม่มีการเพิ่มหรือตัด Wallet</p></div><button onClick={() => switchView("mini-games")} className="promo-button">เล่นมินิเกม <ArrowRight size={15} /></button><div className="promo-decoration">✦</div></section>

        <section className="trust-row"><div><ShieldCheck size={20} /><span><b>สถานะตามจริง</b><small>ไม่แสดงว่าจัดส่งสำเร็จหากยังไม่มีการยืนยัน</small></span></div><div><Zap size={20} /><span><b>Wallet ผ่าน API</b><small>เติมเครดิตเมื่อผู้ให้บริการยืนยันเท่านั้น</small></span></div><div><CircleHelp size={20} /><span><b>คำสั่งซื้อมีผู้ดูแลดำเนินการ</b><small>การเติมเกมอัตโนมัติยังไม่เปิดใช้งาน</small></span></div></section>
      </>}

      {view === "game-topup" && <section className="inner-page"><div className="breadcrumb">หน้าร้าน <span>/</span> เติมเกม</div><div className="page-title-row"><div><span className="section-eyebrow">GAME TOP-UP</span><h1>เติมเกมยังไม่เปิดให้บริการ</h1><p>ยังไม่มี API และ fulfillment provider สำหรับส่งไอเทมเข้าเกม</p></div></div><div className="provider-disabled-card"><span className="provider-disabled-icon"><Gamepad2 size={24} /></span><h2>ปิดการส่งคำสั่งและหัก Wallet ชั่วคราว</h2><p>เมื่อได้รับ API และยืนยันการส่งสินค้าจริงแล้ว จึงจะเปิดระบบเติมเกมได้ ตอนนี้หน้านี้จะไม่สร้าง order หรือแสดงผลสำเร็จจากเบราว์เซอร์</p><button className="outline-button" onClick={() => switchView("store")}>กลับไปเลือกสินค้าที่เปิดขาย <ArrowRight size={15} /></button></div></section>}

      {view === "wallet" && <section className="inner-page"><div className="breadcrumb">หน้าร้าน <span>/</span> กระเป๋าเงิน</div><div className="page-title-row"><div><span className="section-eyebrow">MY WALLET</span><h1>กระเป๋าเงินของฉัน</h1><p>ยอดคงเหลือและประวัติอ่านจาก Wallet ledger ของบัญชีที่เข้าสู่ระบบ</p></div></div>
        {!user ? <div className="auth-required-card"><LockKeyhole size={24} /><h2>เข้าสู่ระบบเพื่อดู Wallet</h2><p>ยอดเงินและประวัติธุรกรรมเป็นข้อมูลส่วนตัวของสมาชิก</p><button className="primary-button" onClick={() => setAuthMode("login")}>เข้าสู่ระบบ / สมัครสมาชิก <ArrowRight size={15} /></button></div> : <>
          <div className="wallet-hero-card"><div><span className="wallet-label"><Wallet size={15} /> ยอดเงินคงเหลือในกระเป๋า</span><div className="wallet-total">{accountLoading ? "กำลังโหลด…" : walletBalance === null ? "ไม่สามารถยืนยันยอดได้" : money(walletBalance)}</div><p>ยอดนี้อ่านจากระบบ Wallet ของบัญชีที่เข้าสู่ระบบ</p></div><div className="wallet-card-art"><span className="wallet-orbit orbit-a" /><span className="wallet-orbit orbit-b" /><span className="wallet-mark">BA</span><span className="wallet-card-label">BLUEARC · MEMBER WALLET</span></div></div>
          <div className="wallet-columns"><div className="form-panel"><div className="panel-title"><div><h2>เติมเงินผ่าน TrueMoney Gift</h2><p>ส่งลิงก์ให้ระบบตรวจสอบก่อนเพิ่มเครดิต</p></div><span className="channel-icon"><Gift size={18} /></span></div><div className="channel-selector"><div className="channel-option selected"><span className="channel-dot tm-dot">T</span><span><b>TrueMoney Gift (ซองอั่งเปา)</b><small>ยอดเงินใช้ตาม response ที่ผู้ให้บริการยืนยัน</small></span><span className="radio-mark" /></div></div><form onSubmit={submitGift}><label className="field-label">ลิงก์ซองของขวัญ TrueMoney<input required type="url" value={giftLink} onChange={(event) => setGiftLink(event.target.value)} placeholder="https://gift.truemoney.com/campaign/?v=..." autoComplete="url" /></label><button className="primary-button form-submit" type="submit" disabled={topupBusy}>{topupBusy ? "กำลังตรวจสอบกับผู้ให้บริการ…" : "ตรวจสอบและเติมเข้า Wallet"} <ArrowRight size={17} /></button></form><div className="warning-note"><ShieldCheck size={15} /><span>ระบบไม่บันทึกลิงก์จริงและไม่ส่งซองซ้ำอัตโนมัติ หากผลกำกวมจะยังไม่เพิ่มเครดิต</span></div>{topupMessage && <div className={`topup-result ${topupTone}`} role="status"><b>{topupTone === "success" ? "ยืนยันรายการแล้ว" : topupTone === "error" ? "ผู้ให้บริการแจ้งข้อผิดพลาด" : "ยังไม่ยืนยันเครดิต"}</b><span>{topupMessage}</span></div>}</div>
            <div className="history-panel"><div className="panel-title"><div><h2>ประวัติ Wallet</h2><p>รายการจริงล่าสุดจาก ledger</p></div><button className="icon-button small-icon" onClick={refreshAccount} aria-label="รีเฟรชประวัติ"><ArrowDownLeft size={16} /></button></div><div className="wallet-history-list">{wallet?.history.map((item) => <div className="history-item" key={item.id}><span className="history-icon">{item.direction === "credit" ? <ArrowDownLeft size={17} /> : <ShoppingBag size={16} />}</span><span className="history-copy"><b>{item.description}</b><small>{dateTime(item.createdAt)} · {item.referenceType}</small></span><strong className={item.direction === "credit" ? "amount-plus" : "amount-minus"}>{item.direction === "credit" ? "+" : "−"}{money(item.amount)}</strong></div>)}{!accountLoading && wallet?.history.length === 0 && <div className="empty-state"><Wallet size={22} /><b>ยังไม่มีรายการ Wallet</b><span>ประวัติจะปรากฏเมื่อมีธุรกรรมที่ backend ยืนยัน</span></div>}</div></div></div>
        </>}
      </section>}

      {view === "mini-games" && <MiniGamesSection settings={defaultMiniGameSettings} />}

      {view === "orders" && <section className="inner-page"><div className="breadcrumb">หน้าร้าน <span>/</span> คำสั่งซื้อของฉัน</div><div className="page-title-row"><div><span className="section-eyebrow">ORDER HISTORY</span><h1>รายการคำสั่งซื้อ</h1><p>สถานะและสินค้าอ้างอิงจากคำสั่งซื้อของบัญชีนี้</p></div></div>
        {!user ? <div className="auth-required-card"><LockKeyhole size={24} /><h2>เข้าสู่ระบบเพื่อดูคำสั่งซื้อ</h2><p>ประวัติคำสั่งซื้อแสดงเฉพาะบัญชีที่เป็นเจ้าของ</p><button className="primary-button" onClick={() => setAuthMode("login")}>เข้าสู่ระบบ <ArrowRight size={15} /></button></div> : <div className="orders-panel"><div className="orders-toolbar"><div className="category-tabs"><button className={orderFilter === "all" ? "category-chip selected" : "category-chip"} onClick={() => setOrderFilter("all")}>ทั้งหมด ({orders.length})</button><button className={orderFilter === "processing" ? "category-chip selected" : "category-chip"} onClick={() => setOrderFilter("processing")}>กำลังดำเนินการ ({orders.filter((order) => !["completed", "failed", "cancelled", "refunded"].includes(order.status)).length})</button><button className={orderFilter === "completed" ? "category-chip selected" : "category-chip"} onClick={() => setOrderFilter("completed")}>เสร็จแล้ว ({orders.filter((order) => order.status === "completed").length})</button></div><button className="outline-button compact" onClick={refreshAccount}>รีเฟรชสถานะ <ArrowDownLeft size={15} /></button></div>
          {accountLoading ? <div className="empty-state"><b>กำลังโหลดคำสั่งซื้อ…</b></div> : accountError ? <div className="empty-state" role="alert"><CircleHelp size={23} /><b>ยังโหลดคำสั่งซื้อไม่ได้</b><span>{accountError}</span><button className="outline-button" onClick={refreshAccount}>ลองอีกครั้ง</button></div> : displayedOrders.length === 0 ? <div className="empty-state"><PackageCheck size={23} /><b>ไม่มีคำสั่งซื้อในรายการนี้</b><span>จะมีรายการแสดงเมื่อ backend บันทึกคำสั่งซื้อจริง</span></div> : <div className="order-table-wrap"><table className="order-table"><thead><tr><th>เลขคำสั่งซื้อ</th><th>สินค้า</th><th>วันที่สั่งซื้อ</th><th>ยอดรวม</th><th>สถานะ</th><th /></tr></thead><tbody>{displayedOrders.map((order) => <tr key={order.id}><td><b>{order.orderNumber}</b><small>{order.paymentMethod || "Wallet"}</small></td><td><OrderProductLabel order={order} /></td><td>{dateTime(order.createdAt)}</td><td><b>{money(order.total)}</b></td><td><span className={`status-chip ${order.status === "completed" ? "status-done" : "status-processing"}`}><span />{statusLabel(order.status)}</span></td><td><button className="text-link small-link" onClick={() => setSelectedOrder(order)}>ดูรายละเอียด</button></td></tr>)}</tbody></table></div>}
        </div>}
      </section>}
    </main>

    <footer className="store-footer"><div className="content-width footer-inner"><div><Brand /><p>BlueArc Digital Store · สถานะธุรกรรมอ้างอิงจากระบบจริง</p></div><div className="footer-links"><button onClick={() => notify("กำลังปรับปรุงเนื้อหาเงื่อนไขการใช้บริการ")}>ข้อกำหนดการใช้งาน</button><button onClick={() => notify("ข้อมูลบัญชีและ Wallet ใช้เฉพาะการดำเนินการใน BlueArc")}>ความเป็นส่วนตัว</button><button onClick={() => notify("กรุณาติดต่อผู้ดูแลร้านผ่านช่องทางที่เจ้าของร้านกำหนด")}>ติดต่อผู้ดูแล</button></div><span className="footer-copy">© {new Date().getFullYear()} BlueArc</span></div></footer>

    {cartOpen && <div className="modal-scrim" onClick={() => setCartOpen(false)}><section className="cart-drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-heading"><div><span className="section-eyebrow">YOUR CART</span><h2>ตะกร้าสินค้า <span>({totalCartItems} ชิ้น)</span></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="ปิดตะกร้า"><X size={19} /></button></div>{cart.length === 0 ? <div className="empty-cart"><span className="empty-cart-icon"><ShoppingBag size={24} /></span><b>ตะกร้ายังว่าง</b><p>เพิ่มสินค้าจากแค็ตตาล็อกจริงเพื่อเริ่มสั่งซื้อ</p><button className="primary-button" onClick={() => setCartOpen(false)}>ไปเลือกสินค้า <ArrowRight size={15} /></button></div> : <><div className="cart-items">{cart.map((item) => <div className="cart-item" key={item.product.id}><ProductArtwork productId={item.product.id} tone={item.product.tone} size="thumb" imageUrl={item.product.imageUrl || undefined} icon={item.product.icon} /><div className="cart-item-info"><b>{item.product.title}</b><small>{item.product.type}</small><div className="cart-qty-inline"><button type="button" onClick={() => setCart((previous) => previous.map((line) => line.product.id === item.product.id ? { ...line, quantity: line.quantity - 1 } : line).filter((line) => line.quantity > 0))}><Minus size={11} /></button><span>{item.quantity}</span><button type="button" onClick={() => setCart((previous) => previous.map((line) => line.product.id === item.product.id ? { ...line, quantity: Math.min(line.product.stockMode === "unlimited" ? 20 : line.product.stock || 1, line.quantity + 1) } : line))}><Plus size={11} /></button></div></div><strong>{money(item.product.price * item.quantity)}</strong><button aria-label="ลบสินค้า" onClick={() => setCart((previous) => previous.filter((line) => line.product.id !== item.product.id))}><X size={15} /></button></div>)}</div><div className="cart-total-row"><span>ยอดรวมโดยประมาณ</span><b>{money(totalCartPrice)}</b></div><p className="cart-note">ราคาสุดท้ายและสต็อกจะถูกตรวจซ้ำจากฐานข้อมูลก่อนตัด Wallet</p><button className="primary-button form-submit" onClick={() => { const first = cart[0]; if (!first) return; setCartOpen(false); openBuyModal(first.product, first.quantity); }}>ดำเนินการสั่งซื้อ <ArrowRight size={15} /></button></>}</section></div>}

    <OrderCheckoutModal product={checkoutProduct} initialQuantity={checkoutQty} walletBalance={walletBalance} isAuthenticated={Boolean(user)} onRequestLogin={() => setAuthMode("login")} onRequestTopUp={() => { setCheckoutProduct(null); switchView("wallet"); }} onClose={() => setCheckoutProduct(null)} onOrderCreated={onOrderCreated} onViewOrders={() => switchView("orders")} />

    {selectedOrder && <div className="checkout-scrim" onClick={() => setSelectedOrder(null)}><motion.div className="order-detail-modal" initial={{ opacity: 0, scale: .95, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} onClick={(event) => event.stopPropagation()}><div className="checkout-header"><div className="checkout-header-title"><span className="checkout-eyebrow">คำสั่งซื้อจากระบบจริง</span><h2>#{selectedOrder.orderNumber}</h2></div><button className="icon-button" onClick={() => setSelectedOrder(null)} aria-label="ปิด"><X size={18} /></button></div><div className="order-detail-body">{selectedOrder.items.map((item, index) => <div className="order-detail-line" key={`${selectedOrder.id}-${index}`}><span><b>{item.title}</b><small>จำนวน {item.quantity} · {money(item.unitPrice)} / ชิ้น</small></span><strong>{money(item.unitPrice * item.quantity)}</strong></div>)}<div className="order-detail-meta"><div><span>วันที่ทำรายการ</span><b>{dateTime(selectedOrder.createdAt)}</b></div><div><span>ช่องทางชำระเงิน</span><b>{selectedOrder.paymentMethod || "BlueArc Wallet"}</b></div><div><span>สถานะ</span><b>{statusLabel(selectedOrder.status)}</b></div></div>{selectedOrder.fulfillmentNote && <div className="fulfillment-note"><b>หมายเหตุจากผู้ดูแล</b><p>{selectedOrder.fulfillmentNote}</p></div>}<button className="primary-button form-submit" onClick={() => setSelectedOrder(null)}>ปิดหน้าต่าง</button></div></motion.div></div>}

    {authMode && <AuthModal mode={authMode} onClose={() => setAuthMode(null)} onSwitch={setAuthMode} onAuthenticated={handleAuth} notify={notify} />}
  </div>;
}
