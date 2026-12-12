import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownLeft,
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  Check,
  Flame,
  Gamepad2,
  Gift,
  Headphones,
  Menu,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { MiniGamesSection } from "@/components/MiniGamesSection";
import { OrderCheckoutModal } from "@/components/OrderCheckoutModal";
import { ProductArtwork } from "@/components/ProductArtwork";
import { sound } from "@/lib/sound";
import type { CartItem, OrderRecord, Product, View } from "@/types/store";

const products: Product[] = [
  {
    id: 1,
    title: "Mobile Legends Diamonds",
    shortName: "MLBB",
    type: "86 Diamonds · เติมเข้า UID ทันที",
    category: "เติมเกม",
    price: 49,
    oldPrice: 59,
    tone: "mint",
    icon: "✦",
    badge: "ขายดีอันดับ 1",
    sold: "1.2k+",
    rating: "4.9",
    deliverySpeed: "เข้าไอดี ~15 วิ",
    description: "แพ็กเพชรยอดนิยมสำหรับสายไต่แรงก์ ใช้แค่ User ID และ Zone ID ไม่ต้องให้รหัสผ่าน ปลอดภัย 100%",
    highlights: ["เติมตรงเข้าเซิร์ฟเวอร์อัตโนมัติ", "ไม่ต้องใช้รหัสผ่านเกม", "รองรับทุกไอดีโซนไทยและโกลบอล"],
    requiresUid: true,
    uidLabel: "User ID",
    serverLabel: "Zone ID (4 หลัก)",
  },
  {
    id: 2,
    title: "Riot Points (Valorant / LoL)",
    shortName: "RIOT",
    type: "575 RP · โค้ด Global",
    category: "บัตรเติมเงิน",
    price: 189,
    tone: "coral",
    icon: "◈",
    badge: "ยอดนิยม",
    sold: "860+",
    rating: "4.9",
    deliverySpeed: "รับโค้ดทันที",
    description: "บัตรเติมเงิน Riot Pin แท้ ใช้แลก VP ใน Valorant หรือ RP ใน League of Legends ได้ทันทีหลังชำระเงิน",
    highlights: ["โค้ดแท้จากตัวแทนจำหน่ายโดยตรง", "รับรหัสหน้าเว็บทันทีไม่ต้องรอแอดมิน", "เก็บประวัติโค้ดไว้ดูย้อนหลังได้"],
    requiresUid: false,
  },
  {
    id: 3,
    title: "Free Fire Diamonds",
    shortName: "FF",
    type: "100 Diamonds · เข้าไว",
    category: "เติมเกม",
    price: 35,
    oldPrice: 39,
    tone: "amber",
    icon: "◆",
    badge: "ลดราคา",
    sold: "740+",
    rating: "4.8",
    deliverySpeed: "เข้าไอดี ~20 วิ",
    description: "เติมเพชร Free Fire ราคาประหยัด ใช้เพียงเลข UID ผู้เล่น กดสั่งแล้วรอรับเพชรในเกมได้เลย",
    highlights: ["ใช้แค่เลข UID ไม่ต้องล็อกอิน", "คิดเรทราคาคุ้มกว่าเติมในเกม", "รับประกันเพชรเข้าครบทุกเม็ด"],
    requiresUid: true,
    uidLabel: "Player UID",
  },
  {
    id: 4,
    title: "Steam Wallet Code",
    shortName: "STEAM",
    type: "฿100 · โซนไทย (THB)",
    category: "บัตรเติมเงิน",
    price: 100,
    tone: "blue",
    icon: "S",
    badge: "พร้อมส่ง",
    sold: "520+",
    rating: "5.0",
    deliverySpeed: "รับโค้ดทันที",
    description: "รหัสเติมเงิน Steam Wallet โซนประเทศไทย (THB) เติมเต็มจำนวน 100 บาท ไม่หักค่าธรรมเนียมเพิ่ม",
    highlights: ["รับโค้ดทันทีหลังกดสั่งซื้อ", "ใช้ซื้อเกมและไอเทมในตลาดชุมชนได้", "มีทีมงานช่วยเช็กหากโค้ดมีปัญหา"],
    requiresUid: false,
  },
  {
    id: 5,
    title: "Roblox Digital Credit",
    shortName: "ROBUX",
    type: "400 Robux · Gift Card",
    category: "โค้ดดิจิทัล",
    price: 149,
    tone: "lavender",
    icon: "⬡",
    sold: "390+",
    rating: "4.9",
    deliverySpeed: "รับโค้ดทันที",
    description: "บัตรของขวัญ Roblox สำหรับแลกเป็น Robux เข้าบัญชี ปลอดภัย ไม่เสี่ยงโดนแบน ใช้งานง่ายผ่านหน้า Redeem",
    highlights: ["โค้ด Global ใช้ได้ทุกบัญชี", "แถมไอเทมโบนัสประจำเดือนจาก Roblox", "ส่งโค้ดอัตโนมัติ 24 ชั่วโมง"],
    requiresUid: false,
  },
  {
    id: 6,
    title: "PUBG Mobile UC",
    shortName: "PUBG",
    type: "60 UC · Global ID",
    category: "เติมเกม",
    price: 39,
    tone: "sand",
    icon: "▣",
    sold: "310+",
    rating: "4.8",
    deliverySpeed: "เข้าไอดี ~25 วิ",
    description: "เติม UC เกม PUBG Mobile เวอร์ชัน Global ด้วย Character ID สะดวก รวดเร็ว ทันใจสายเปิดกล่อง",
    highlights: ["รองรับเฉพาะเซิร์ฟเวอร์ Global", "ตรวจสอบชื่อตัวละครให้อัตโนมัติ", "มีทีมงานคอยดูแลตลอด 24 ชม."],
    requiresUid: true,
    uidLabel: "Character ID",
  },
];

const categories = ["ทั้งหมด", "เติมเกม", "บัตรเติมเงิน", "โค้ดดิจิทัล"];

const initialOrders: OrderRecord[] = [
  {
    id: "BA-261212-0042",
    productId: 1,
    productTitle: "Mobile Legends Diamonds",
    productTone: "mint",
    productIcon: "✦",
    quantity: 1,
    date: "12 ธ.ค. 2026 · 20:18",
    amount: 49,
    status: "preparing",
    paymentMethod: "BlueArc Wallet",
    targetAccount: "ID 48291044 (2019)",
    note: "86 Diamonds · กำลังส่งเข้าไอดี",
  },
  {
    id: "BA-261211-0038",
    productId: 4,
    productTitle: "Steam Wallet Code",
    productTone: "blue",
    productIcon: "S",
    quantity: 1,
    date: "11 ธ.ค. 2026 · 18:45",
    amount: 100,
    status: "completed",
    paymentMethod: "PromptPay QR",
    targetAccount: "รับโค้ดหน้าเว็บ",
    digitalCode: "STM-8X4P-9K2M-7Q1W",
    note: "฿100 · โซนไทย (THB)",
  },
  {
    id: "BA-261210-0027",
    productId: 3,
    productTitle: "Free Fire Diamonds",
    productTone: "amber",
    productIcon: "◆",
    quantity: 1,
    date: "10 ธ.ค. 2026 · 15:09",
    amount: 35,
    status: "completed",
    paymentMethod: "TrueMoney Wallet",
    targetAccount: "UID 194827365",
    note: "100 Diamonds · จัดส่งสำเร็จ",
  },
];

const liveFeedItems = [
  "คุณ Tanakorn*** เพิ่งเติม Mobile Legends 86 Diamonds · 14 วินาทีที่แล้ว",
  "คุณ Mint*** รับโค้ด Steam Wallet ฿100 · 38 วินาทีที่แล้ว",
  "คุณ Beam*** ได้รับโบนัส +฿50 จากวงล้อนำโชค · 1 นาทีที่แล้ว",
  "คุณ Oat*** เพิ่งเติม Free Fire 100 Diamonds · 2 นาทีที่แล้ว",
];

function money(value: number) {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 0,
  }).format(value);
}

function Brand() {
  return (
    <span className="brand-lockup">
      <span className="brand-symbol">
        <span />
      </span>
      <span>
        Blue<span className="brand-blue">Arc</span>
      </span>
    </span>
  );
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

  const [walletBalance, setWalletBalance] = useState(1250);
  const [walletHistory, setWalletHistory] = useState([
    { id: "TP-261212-018", channel: "TrueMoney อั่งเปา", amount: "+฿300.00", date: "วันนี้ · 14:32", status: "เข้ากระเป๋าแล้ว" },
    { id: "TP-261211-104", channel: "PromptPay QR", amount: "+฿150.00", date: "11 ธ.ค. 2026", status: "สำเร็จ" },
  ]);

  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  const [orderFilter, setOrderFilter] = useState<"all" | "preparing" | "completed">("all");
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [copiedOrderCode, setCopiedOrderCode] = useState(false);

  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);
  const [checkoutQty, setCheckoutQty] = useState(1);

  const [giftLink, setGiftLink] = useState("");
  const [giftAmount, setGiftAmount] = useState("100");
  const [topupRef, setTopupRef] = useState("");

  const [playerId, setPlayerId] = useState("");
  const [playerServer, setPlayerServer] = useState("");
  const [game, setGame] = useState("Mobile Legends");
  const [pack, setPack] = useState("86 Diamonds · ฿49");
  const [gameRef, setGameRef] = useState("");

  const [tickerIndex, setTickerIndex] = useState(0);
  const [dealSeconds, setDealSeconds] = useState(8078);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const tickerTimer = window.setInterval(() => {
      setTickerIndex((i) => (i + 1) % liveFeedItems.length);
    }, 3800);
    const dealTimer = window.setInterval(() => {
      setDealSeconds((s) => (s > 0 ? s - 1 : 8640));
    }, 1000);
    return () => {
      window.clearInterval(tickerTimer);
      window.clearInterval(dealTimer);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setView("store");
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const toggleSound = () => {
    const next = !soundOn;
    sound.enabled = next;
    setSoundOn(next);
    if (next) sound.playClick();
  };

  const notify = (message: string) => {
    setNotice(message);
  };

  const visibleProducts = useMemo(
    () =>
      products.filter((product) => {
        const matchesCategory = category === "ทั้งหมด" || product.category === category;
        const matchesSearch = `${product.title} ${product.type} ${product.category}`
          .toLowerCase()
          .includes(search.toLowerCase());
        return matchesCategory && matchesSearch;
      }),
    [category, search]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === "all") return orders;
    if (orderFilter === "preparing") return orders.filter((o) => o.status !== "completed");
    return orders.filter((o) => o.status === "completed");
  }, [orders, orderFilter]);

  const addToCart = (product: Product) => {
    sound.playClick();
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    notify(`เพิ่ม ${product.title} ลงตะกร้าแล้ว`);
  };

  const openBuyModal = (product: Product, qty = 1) => {
    sound.playClick();
    setCheckoutProduct(product);
    setCheckoutQty(qty);
  };

  const handleOrderCreated = (newOrder: OrderRecord, paidWithWallet: boolean) => {
    setOrders((prev) => [newOrder, ...prev]);
    if (paidWithWallet) {
      setWalletBalance((prev) => Math.max(0, prev - newOrder.amount));
      setWalletHistory((prev) => [
        {
          id: newOrder.id,
          channel: `ชำระ ${newOrder.productTitle}`,
          amount: `-฿${newOrder.amount}.00`,
          date: "เมื่อสักครู่",
          status: "ชำระสำเร็จ",
        },
        ...prev,
      ]);
    }
  };

  const handleMiniGameBonus = (amount: number, reason: string) => {
    setWalletBalance((prev) => prev + amount);
    setWalletHistory((prev) => [
      {
        id: `BONUS-${Math.floor(1000 + Math.random() * 9000)}`,
        channel: reason,
        amount: `+฿${amount}.00`,
        date: "เมื่อสักครู่",
        status: "โบนัสเข้ากระเป๋า",
      },
      ...prev,
    ]);
    notify(`ยินดีด้วย! ได้รับเครดิต +฿${amount} จาก${reason}`);
  };

  const submitGift = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!giftLink.trim()) return;
    const amt = Math.max(10, Number(giftAmount) || 100);
    const ref = `TP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    setTopupRef(ref);
    setWalletBalance((prev) => prev + amt);
    setWalletHistory((prev) => [
      {
        id: ref,
        channel: "TrueMoney อั่งเปา",
        amount: `+฿${amt}.00`,
        date: "เมื่อสักครู่",
        status: "เติมเงินสำเร็จ",
      },
      ...prev,
    ]);
    sound.playSuccess();
    notify(`เติมเงิน +${money(amt)} เข้า Wallet เรียบร้อยแล้ว!`);
    setGiftLink("");
  };

  const submitGameTopup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!playerId.trim()) return;
    const matched =
      products.find((p) => p.title.toLowerCase().includes(game.toLowerCase())) || products[0];
    const priceMatch = pack.match(/฿(\d+)/);
    const priceVal = priceMatch ? Number(priceMatch[1]) : matched.price;
    if (walletBalance < priceVal) {
      setGameRef("");
      notify(`ยอดเงินใน BlueArc Wallet ไม่เพียงพอ ต้องมี ${money(priceVal)} (คงเหลือ ${money(walletBalance)})`);
      return;
    }
    const ref = `BA-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
    setGameRef(ref);

    const newOrder: OrderRecord = {
      id: ref,
      productId: matched.id,
      productTitle: `${game} (${pack.split(" · ")[0]})`,
      productTone: matched.tone,
      productIcon: matched.icon,
      quantity: 1,
      date: "เมื่อสักครู่",
      amount: priceVal,
      status: "completed",
      paymentMethod: "BlueArc Wallet",
      targetAccount: `${playerId}${playerServer ? ` (${playerServer})` : ""}`,
      note: pack,
    };

    handleOrderCreated(newOrder, true);
    sound.playSuccess();
    notify(`ส่งรายการเติม ${game} เรียบร้อย · เลขอ้างอิง ${ref}`);
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const totalCartPrice = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const switchView = (next: View) => {
    sound.playClick();
    setView(next);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const formatDealTime = (secs: number) => {
    const h = String(Math.floor(secs / 3600)).padStart(2, "0");
    const m = String(Math.floor((secs % 3600) / 60)).padStart(2, "0");
    const s = String(secs % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  };

  return (
    <div className="store-app">
      <div className="topline">
        <span>
          <Sparkles size={13} /> BlueArc Digital Store · ส่งไว 24 ชม.
        </span>
        <span className="topline-message">
          <AnimatePresence mode="wait">
            <motion.span
              key={tickerIndex}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="live-ticker-text"
            >
              <span className="live-pulse-dot" />
              {liveFeedItems[tickerIndex]}
            </motion.span>
          </AnimatePresence>
        </span>
        <span className="demo-badge demo-badge-small">
          <span className="demo-dot" /> ร้านจำลอง Interactive
        </span>
      </div>

      <header className="store-header">
        <div className="header-inner">
          <Link href="/" className="brand-link" onClick={() => switchView("store")}>
            <Brand />
          </Link>
          <nav className={`main-nav ${mobileMenu ? "nav-open" : ""}`} aria-label="เมนูหลัก">
            <button className={view === "store" ? "nav-item active" : "nav-item"} onClick={() => switchView("store")}>
              หน้าร้าน
            </button>
            <button className={view === "game-topup" ? "nav-item active" : "nav-item"} onClick={() => switchView("game-topup")}>
              เติมเกมด่วน
            </button>
            <button className={view === "wallet" ? "nav-item active" : "nav-item"} onClick={() => switchView("wallet")}>
              กระเป๋าเงิน
            </button>
            <button className={view === "mini-games" ? "nav-item active" : "nav-item"} onClick={() => switchView("mini-games")}>
              มินิเกม <span className="nav-hot-dot">ลุ้นฟรี</span>
            </button>
            <button className={view === "orders" ? "nav-item active" : "nav-item"} onClick={() => switchView("orders")}>
              คำสั่งซื้อ ({orders.length})
            </button>
          </nav>

          <div className="header-actions">
            <button
              className="icon-button sound-toggle-btn"
              onClick={toggleSound}
              aria-label={soundOn ? "ปิดเสียงเอฟเฟกต์" : "เปิดเสียงเอฟเฟกต์"}
              title={soundOn ? "เปิดเสียงอยู่" : "ปิดเสียงอยู่"}
            >
              {soundOn ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>

            <button className="balance-pill" onClick={() => switchView("wallet")}>
              <Wallet size={16} />
              <span>{money(walletBalance)}</span>
            </button>

            <button
              className="icon-button cart-button"
              aria-label="เปิดตะกร้า"
              onClick={() => {
                sound.playClick();
                setCartOpen(true);
              }}
            >
              <ShoppingCart size={19} />
              <span>{totalCartItems}</span>
            </button>

            <Link href="/admin" className="admin-link">
              <span className="admin-avatar">A</span>
              <span>หลังบ้าน</span>
              <ChevronDown size={14} />
            </Link>

            <button
              className="icon-button menu-button"
              aria-label="เปิดเมนู"
              onClick={() => setMobileMenu(!mobileMenu)}
            >
              {mobileMenu ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {notice && (
          <motion.div
            className="toast-note"
            role="status"
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
          >
            <BadgeCheck size={17} />
            <span>{notice}</span>
            <button onClick={() => setNotice("")} aria-label="ปิดข้อความ">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="content-width main-content">
        {view === "store" && (
          <>
            <section className="hero-panel">
              <div className="hero-copy">
                <span className="hero-kicker">
                  <span className="kicker-line" /> BLUEARC DIGITAL STORE
                </span>
                <h1>
                  เติมเกมโปรด
                  <br />
                  <span>ไวทันใจใน 15 วินาที</span>
                </h1>
                <p>
                  รวมแพ็กเติมเกม บัตรเติมเงิน และโค้ดดิจิทัลของแท้ไว้ครบในที่เดียว
                  <br className="desktop-break" /> สั่งปุ๊บระบบจัดแพ็กส่งให้ปั๊บ เช็กสถานะได้เรียลไทม์
                </p>
                <div className="hero-actions">
                  <button className="primary-button" onClick={() => switchView("game-topup")}>
                    เริ่มเติมเกมเลย <ArrowRight size={17} />
                  </button>
                  <button className="hero-secondary" onClick={() => switchView("mini-games")}>
                    เล่นมินิเกมลุ้นเครดิต <Gamepad2 size={16} />
                  </button>
                </div>
                <div className="hero-trust">
                  <span>
                    <ShieldCheck size={15} /> ประกันเข้าไอดี 100%
                  </span>
                  <span>
                    <Zap size={15} /> จัดส่งอัตโนมัติ 24 ชม.
                  </span>
                  <span>
                    <Headphones size={15} /> แอดมินคนจริงดูแลตลอด
                  </span>
                </div>
              </div>

              <div className="hero-art">
                <div className="hero-art-glow" />
                <motion.button
                  type="button"
                  className="hero-floating-card"
                  whileHover={{ y: -4, scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => openBuyModal(products[0])}
                >
                  <span className="floating-card-icon">
                    <Flame size={19} />
                  </span>
                  <span>
                    <b>Flash Deal · Mobile Legends 86 💎</b>
                    <small>เหลือเวลา {formatDealTime(dealSeconds)} · ลดเหลือ ฿49</small>
                  </span>
                  <span className="floating-arrow">
                    <ArrowRight size={16} />
                  </span>
                </motion.button>
              </div>
              <div className="hero-index">
                <span>ONLINE</span>
                <span className="hero-index-line" />
                <span>24/7</span>
              </div>
            </section>

            <section className="quick-services" aria-label="บริการร้าน">
              <button onClick={() => switchView("game-topup")} className="service-card">
                <span className="service-icon service-cyan">
                  <Gamepad2 size={20} />
                </span>
                <span>
                  <b>เติมเกมด้วย UID</b>
                  <small>ไม่ต้องใช้รหัสผ่าน เข้าไวใน 15 วิ</small>
                </span>
                <ArrowRight size={16} className="service-arrow" />
              </button>
              <button onClick={() => switchView("wallet")} className="service-card">
                <span className="service-icon service-purple">
                  <Gift size={20} />
                </span>
                <span>
                  <b>เติมเงินเข้ากระเป๋า</b>
                  <small>รองรับ TrueMoney อั่งเปา และ QR</small>
                </span>
                <ArrowRight size={16} className="service-arrow" />
              </button>
              <button onClick={() => switchView("orders")} className="service-card">
                <span className="service-icon service-green">
                  <PackageCheck size={20} />
                </span>
                <span>
                  <b>ติดตามสถานะออเดอร์</b>
                  <small>ดูประวัติการสั่งซื้อและโค้ดของคุณ</small>
                </span>
                <ArrowRight size={16} className="service-arrow" />
              </button>
            </section>

            <section className="section-block product-section">
              <div className="section-heading">
                <div>
                  <span className="section-eyebrow">RECOMMENDED PACKS</span>
                  <h2>
                    สินค้าขายดีประจำร้าน <span className="heading-dot">.</span>
                  </h2>
                  <p>กดที่สินค้าเพื่อดูรายละเอียด รูปสินค้า และสั่งซื้อได้ทันที</p>
                </div>
                <button
                  className="text-link"
                  onClick={() => {
                    sound.playClick();
                    setCategory("ทั้งหมด");
                    setSearch("");
                  }}
                >
                  ดูทั้งหมด <ArrowRight size={15} />
                </button>
              </div>

              <div className="filter-row">
                <div className="category-tabs">
                  {categories.map((item) => (
                    <button
                      key={item}
                      className={category === item ? "category-chip selected" : "category-chip"}
                      onClick={() => {
                        sound.playClick();
                        setCategory(item);
                      }}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <label className="search-box">
                  <Search size={16} />
                  <input
                    ref={searchInputRef}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="ค้นหาเกมหรือบัตรเติมเงิน..."
                  />
                  <kbd>⌘K</kbd>
                </label>
              </div>

              <div className="product-grid">
                {visibleProducts.map((product) => (
                  <motion.article
                    className="product-card"
                    key={product.id}
                    whileHover={{ y: -4 }}
                    transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  >
                    <div
                      className="product-card-clickable"
                      onClick={() => openBuyModal(product)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") openBuyModal(product);
                      }}
                    >
                      <div className={`product-art ${product.tone}`}>
                        <ProductArtwork productId={product.id} tone={product.tone} size="card" />
                        {product.badge && <span className="product-badge">{product.badge}</span>}
                        <span className="product-speed-pill">
                          <Zap size={11} /> {product.deliverySpeed}
                        </span>
                      </div>
                      <div className="product-info-top">
                        <span className="product-type">
                          {product.category} <span className="type-dot">·</span> ขายแล้ว {product.sold}
                          <span className="product-rating">
                            <Star size={11} /> {product.rating}
                          </span>
                        </span>
                        <h3>{product.title}</h3>
                        <p>{product.type}</p>
                      </div>
                    </div>

                    <div className="product-info-bottom">
                      <div className="product-bottom">
                        <div>
                          <strong>{money(product.price)}</strong>
                          {product.oldPrice && <del>{money(product.oldPrice)}</del>}
                        </div>
                      </div>
                      <div className="product-action-row">
                        <button className="buy-now-button" onClick={() => openBuyModal(product)}>
                          สั่งซื้อเลย <ArrowRight size={14} />
                        </button>
                        <button
                          className="add-button"
                          aria-label={`เพิ่ม ${product.title} ลงตะกร้า`}
                          onClick={() => addToCart(product)}
                        >
                          <Plus size={17} />
                        </button>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </div>

              {visibleProducts.length === 0 && (
                <div className="empty-state">
                  <Search size={24} />
                  <b>ไม่พบสินค้าที่ตรงกับ "{search}"</b>
                  <span>ลองค้นหาชื่อเกมอื่น หรือกด "ดูทั้งหมด" ด้านบน</span>
                </div>
              )}
            </section>

            <section className="promo-strip">
              <div className="promo-icon">
                <Gamepad2 size={24} />
              </div>
              <div>
                <span>กิจกรรมประจำวัน</span>
                <h3>เล่นมินิเกมลุ้นรับเครดิตฟรีเข้ากระเป๋า</h3>
                <p>หมุนวงล้อ โยนเหรียญ เปิดกล่อง หรือเป่ายิ้งฉุบชนะบอท ใช้เป็นส่วนลดสั่งซื้อได้ทันที</p>
              </div>
              <button onClick={() => switchView("mini-games")} className="promo-button">
                ไปหน้ามินิเกม <ArrowRight size={15} />
              </button>
              <div className="promo-decoration">✦</div>
            </section>

            <section className="trust-row">
              <div>
                <ShieldCheck size={20} />
                <span>
                  <b>รับประกันสินค้าทุกออเดอร์</b>
                  <small>โค้ดมีปัญหาหรือยอดไม่เข้า เปลี่ยน/คืนทันที</small>
                </span>
              </div>
              <div>
                <Zap size={20} />
                <span>
                  <b>แพ็กและส่งอัตโนมัติ</b>
                  <small>เช็กสถานะการจัดเตรียมสินค้าได้แบบเรียลไทม์</small>
                </span>
              </div>
              <div>
                <CircleHelp size={20} />
                <span>
                  <b>ทีมงานเกมเมอร์ดูแล 24 ชม.</b>
                  <small>ติดขัดตรงไหนทักแชทสอบถามได้ตลอด</small>
                </span>
              </div>
            </section>
          </>
        )}

        {view === "game-topup" && (
          <section className="inner-page">
            <div className="breadcrumb">
              หน้าร้าน <span>/</span> เติมเกมด่วน
            </div>
            <div className="page-title-row">
              <div>
                <span className="section-eyebrow">DIRECT TOP-UP</span>
                <h1>เติมเกมด้วย Player ID</h1>
                <p>ไม่ต้องให้รหัสผ่าน กรอก UID ให้ถูกต้องแล้วกดสั่งซื้อได้เลย</p>
              </div>
            </div>
            <div className="split-layout">
              <div className="form-panel">
                <form onSubmit={submitGameTopup}>
                  <div className="form-step">
                    <span>01</span>
                    <div>
                      <h3>เลือกเกมที่ต้องการเติม</h3>
                      <p>ระบบเชื่อมต่อเซิร์ฟเวอร์เกมโดยตรง</p>
                    </div>
                  </div>
                  <label className="field-label">
                    เกม
                    <select value={game} onChange={(event) => setGame(event.target.value)}>
                      <option>Mobile Legends</option>
                      <option>Free Fire</option>
                      <option>PUBG Mobile</option>
                      <option>Riot Points</option>
                      <option>Roblox</option>
                    </select>
                  </label>
                  <div className="form-step step-spaced">
                    <span>02</span>
                    <div>
                      <h3>กรอกข้อมูลบัญชีผู้เล่น</h3>
                      <p>เช็กตัวเลข UID ให้ครบถ้วนก่อนกดยืนยัน</p>
                    </div>
                  </div>
                  <div className="field-grid">
                    <label className="field-label">
                      Player ID / UID
                      <input
                        required
                        value={playerId}
                        onChange={(event) => setPlayerId(event.target.value)}
                        placeholder="เช่น 123456789"
                      />
                    </label>
                    <label className="field-label">
                      Server / Zone (ถ้ามี)
                      <input
                        value={playerServer}
                        onChange={(event) => setPlayerServer(event.target.value)}
                        placeholder="เช่น 2001"
                      />
                    </label>
                  </div>
                  <div className="form-step step-spaced">
                    <span>03</span>
                    <div>
                      <h3>เลือกแพ็กเกจ</h3>
                      <p>ราคาพิเศษสำหรับสมาชิก BlueArc</p>
                    </div>
                  </div>
                  <label className="field-label">
                    แพ็กเกจ
                    <select value={pack} onChange={(event) => setPack(event.target.value)}>
                      <option>86 Diamonds · ฿49</option>
                      <option>172 Diamonds · ฿95</option>
                      <option>257 Diamonds · ฿139</option>
                      <option>Weekly Diamond Pass · ฿89</option>
                    </select>
                  </label>
                  <div className="form-price-row">
                    <span>ยอดชำระ</span>
                    <b>
                      {pack.includes("95")
                        ? "฿95"
                        : pack.includes("139")
                          ? "฿139"
                          : pack.includes("89")
                            ? "฿89"
                            : "฿49"}
                    </b>
                  </div>
                  <button className="primary-button form-submit" type="submit">
                    ยืนยันเติมเกมทันที <ArrowRight size={17} />
                  </button>
                  <p className="form-footnote">
                    <ShieldCheck size={14} /> ชำระผ่าน BlueArc Wallet เมื่อมียอดเพียงพอ (คงเหลือ {money(walletBalance)})
                  </p>
                </form>
              </div>
              <aside className="side-info-card">
                <div className="side-info-icon">
                  <Gamepad2 size={22} />
                </div>
                <h3>คำแนะนำก่อนเติม</h3>
                <ul>
                  <li>คัดลอก Player ID จากหน้าโปรไฟล์ในเกมเพื่อป้องกันการพิมพ์ผิด</li>
                  <li>เพชร/คูปองจะถูกจัดส่งเข้าบัญชีภายใน 15-30 วินาทีหลังยืนยัน</li>
                  <li>สามารถติดตามสถานะและดูใบเสร็จได้ที่แท็บ "คำสั่งซื้อ"</li>
                </ul>
                <div className="provider-status">
                  <span className="status-dot green" /> ระบบจัดส่งอัตโนมัติ <b>ออนไลน์</b>
                </div>
              </aside>
            </div>
            {gameRef && (
              <div className="result-card">
                <span className="result-icon">
                  <PackageCheck size={18} />
                </span>
                <div>
                  <b>ส่งรายการเติมเกมสำเร็จ!</b>
                  <p>
                    เลขอ้างอิง {gameRef} · {game} ({pack}) · บันทึกลงประวัติคำสั่งซื้อแล้ว
                  </p>
                </div>
                <button className="text-link" onClick={() => switchView("orders")}>
                  ดูออเดอร์ <ArrowRight size={14} />
                </button>
              </div>
            )}
          </section>
        )}

        {view === "wallet" && (
          <section className="inner-page">
            <div className="breadcrumb">
              หน้าร้าน <span>/</span> กระเป๋าเงิน
            </div>
            <div className="page-title-row">
              <div>
                <span className="section-eyebrow">MY WALLET</span>
                <h1>กระเป๋าเงินของฉัน</h1>
                <p>เติมเครดิตเก็บไว้ใช้ช้อปสะดวก หรือสะสมโบนัสจากมินิเกม</p>
              </div>
            </div>
            <div className="wallet-hero-card">
              <div>
                <span className="wallet-label">
                  <Wallet size={15} /> ยอดเงินคงเหลือในกระเป๋า
                </span>
                <div className="wallet-total">
                  {money(walletBalance)}
                  <span>.00</span>
                </div>
                <p>ใช้ชำระค่าสินค้าและเติมเกมได้ทันที ไม่มีขั้นต่ำ</p>
              </div>
              <div className="wallet-card-art">
                <span className="wallet-orbit orbit-a" />
                <span className="wallet-orbit orbit-b" />
                <span className="wallet-mark">BA</span>
                <span className="wallet-card-label">BLUEARC · MEMBER WALLET</span>
              </div>
            </div>
            <div className="wallet-columns">
              <div className="form-panel">
                <div className="panel-title">
                  <div>
                    <h2>เติมเงินผ่าน TrueMoney อั่งเปา</h2>
                    <p>วางลิงก์ซองของขวัญเพื่อรับเครดิตเข้ากระเป๋า</p>
                  </div>
                  <span className="channel-icon">
                    <Gift size={18} />
                  </span>
                </div>
                <div className="channel-selector">
                  <button type="button" className="channel-option selected">
                    <span className="channel-dot tm-dot">T</span>
                    <span>
                      <b>TrueMoney Gift (ซองอั่งเปา)</b>
                      <small>ไม่มีค่าธรรมเนียม · เครดิตเข้าทันที</small>
                    </span>
                    <span className="radio-mark" />
                  </button>
                  <button
                    type="button"
                    className="channel-option disabled"
                    onClick={() => notify("ระบบ PromptPay QR กำลังอัปเดต ใช้ซองอั่งเปาก่อนได้เลย")}
                  >
                    <span className="channel-dot qr-dot">▦</span>
                    <span>
                      <b>พร้อมเพย์ QR Code</b>
                      <small>เปิดให้บริการเร็ว ๆ นี้</small>
                    </span>
                    <span className="coming-soon">เร็ว ๆ นี้</span>
                  </button>
                </div>
                <form onSubmit={submitGift}>
                  <label className="field-label">
                    ลิงก์ซองของขวัญ TrueMoney
                    <input
                      required
                      value={giftLink}
                      onChange={(event) => setGiftLink(event.target.value)}
                      placeholder="https://gift.truemoney.com/campaign/?v=..."
                    />
                  </label>
                  <label className="field-label">
                    จำนวนเงิน (บาท)
                    <input
                      type="number"
                      min="10"
                      value={giftAmount}
                      onChange={(e) => setGiftAmount(e.target.value)}
                      placeholder="เช่น 100"
                    />
                  </label>
                  <button className="primary-button form-submit" type="submit">
                    ยืนยันเติมเงินเข้า Wallet <ArrowRight size={17} />
                  </button>
                </form>
              </div>

              <div className="history-panel">
                <div className="panel-title">
                  <div>
                    <h2>ประวัติธุรกรรมล่าสุด</h2>
                    <p>อัปเดตแบบเรียลไทม์</p>
                  </div>
                  <button
                    className="icon-button small-icon"
                    onClick={() => notify("อัปเดตรายการล่าสุดแล้ว")}
                    aria-label="รีเฟรชประวัติ"
                  >
                    <ArrowDownLeft size={16} />
                  </button>
                </div>
                <div className="wallet-history-list">
                  {walletHistory.map((item) => (
                    <div className="history-item" key={item.id}>
                      <span className="history-icon">
                        <ArrowDownLeft size={17} />
                      </span>
                      <span className="history-copy">
                        <b>{item.channel}</b>
                        <small>
                          {item.id} · {item.date}
                        </small>
                        <small className="pending-text">{item.status}</small>
                      </span>
                      <strong className={item.amount.startsWith("+") ? "amount-plus" : "amount-minus"}>
                        {item.amount}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {topupRef && (
              <div className="result-card">
                <span className="result-icon">
                  <BadgeCheck size={18} />
                </span>
                <div>
                  <b>เติมเงินสำเร็จ!</b>
                  <p>
                    เลขอ้างอิง {topupRef} · ยอดเงินเข้ากระเป๋าเรียบร้อยแล้ว
                  </p>
                </div>
              </div>
            )}
          </section>
        )}

        {view === "mini-games" && <MiniGamesSection onAddBonus={handleMiniGameBonus} />}

        {view === "orders" && (
          <section className="inner-page">
            <div className="breadcrumb">
              หน้าร้าน <span>/</span> คำสั่งซื้อของฉัน
            </div>
            <div className="page-title-row">
              <div>
                <span className="section-eyebrow">ORDER HISTORY</span>
                <h1>รายการคำสั่งซื้อ</h1>
                <p>เช็กสถานะการจัดเตรียมสินค้า ประวัติการเติมเกม และโค้ดดิจิทัลของคุณ</p>
              </div>
            </div>

            <div className="orders-panel">
              <div className="orders-toolbar">
                <div className="category-tabs">
                  <button
                    className={orderFilter === "all" ? "category-chip selected" : "category-chip"}
                    onClick={() => setOrderFilter("all")}
                  >
                    ทั้งหมด ({orders.length})
                  </button>
                  <button
                    className={orderFilter === "preparing" ? "category-chip selected" : "category-chip"}
                    onClick={() => setOrderFilter("preparing")}
                  >
                    กำลังจัดเตรียม ({orders.filter((o) => o.status !== "completed").length})
                  </button>
                  <button
                    className={orderFilter === "completed" ? "category-chip selected" : "category-chip"}
                    onClick={() => setOrderFilter("completed")}
                  >
                    จัดส่งสำเร็จ ({orders.filter((o) => o.status === "completed").length})
                  </button>
                </div>
                <button
                  className="outline-button compact"
                  onClick={() => {
                    sound.playClick();
                    notify("อัปเดตสถานะคำสั่งซื้อล่าสุดแล้ว");
                  }}
                >
                  รีเฟรชสถานะ <ArrowDownLeft size={15} />
                </button>
              </div>

              <div className="order-table-wrap">
                <table className="order-table">
                  <thead>
                    <tr>
                      <th>เลขที่ออเดอร์</th>
                      <th>สินค้า</th>
                      <th>วันที่สั่งซื้อ</th>
                      <th>ยอดรวม</th>
                      <th>สถานะ</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <b>{order.id}</b>
                          <small>{order.paymentMethod}</small>
                        </td>
                        <td>
                          <div className="order-product-cell">
                            <span className={`order-product-icon ${order.productTone}`}>
                              {order.productIcon}
                            </span>
                            <div>
                              <b>{order.productTitle}</b>
                              <small>{order.targetAccount}</small>
                            </div>
                          </div>
                        </td>
                        <td>{order.date}</td>
                        <td>
                          <b>{money(order.amount)}</b>
                        </td>
                        <td>
                          <span
                            className={`status-chip ${order.status === "completed" ? "status-done" : "status-processing"}`}
                          >
                            <span />
                            {order.status === "completed" ? "จัดส่งสำเร็จ" : "กำลังจัดเตรียมสินค้า"}
                          </span>
                        </td>
                        <td>
                          <button
                            className="text-link small-link"
                            onClick={() => {
                              sound.playClick();
                              setSelectedOrder(order);
                              setCopiedOrderCode(false);
                            }}
                          >
                            ดูรายละเอียด
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="store-footer">
        <div className="content-width footer-inner">
          <div>
            <Brand />
            <p>ร้านดิจิทัลเพื่อเกมเมอร์ · ส่งไว 24 ชม. มีแอดมินดูแล</p>
          </div>
          <div className="footer-links">
            <button onClick={() => notify("เงื่อนไขการใช้งานร้านค้า BlueArc")}>ข้อกำหนดการใช้งาน</button>
            <button onClick={() => notify("ข้อมูลผู้เล่นถูกเก็บรักษาอย่างปลอดภัย")}>นโยบายความเป็นส่วนตัว</button>
            <button onClick={() => notify("แอดมินออนไลน์ตลอด 24 ชม. ทักได้ทุกเมื่อ")}>ติดต่อแอดมิน</button>
          </div>
          <span className="footer-copy">© 2026 BlueArc Digital Store</span>
        </div>
      </footer>

      {cartOpen && (
        <div className="modal-scrim" onClick={() => setCartOpen(false)}>
          <section className="cart-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="drawer-heading">
              <div>
                <span className="section-eyebrow">YOUR CART</span>
                <h2>
                  ตะกร้าสินค้า <span>({totalCartItems} ชิ้น)</span>
                </h2>
              </div>
              <button className="icon-button" onClick={() => setCartOpen(false)} aria-label="ปิดตะกร้า">
                <X size={19} />
              </button>
            </div>
            {cart.length === 0 ? (
              <div className="empty-cart">
                <span className="empty-cart-icon">
                  <ShoppingBag size={24} />
                </span>
                <b>ตะกร้ายังว่างอยู่เลย</b>
                <p>เลือกแพ็กเกมหรือบัตรเติมเงินที่ชอบ แล้วมากดสั่งซื้อที่นี่ได้เลย</p>
                <button className="primary-button" onClick={() => setCartOpen(false)}>
                  ไปเลือกดูสินค้า <ArrowRight size={15} />
                </button>
              </div>
            ) : (
              <>
                <div className="cart-items">
                  {cart.map((item) => (
                    <div className="cart-item" key={item.product.id}>
                      <ProductArtwork productId={item.product.id} tone={item.product.tone} size="thumb" />
                      <div className="cart-item-info">
                        <b>{item.product.title}</b>
                        <small>{item.product.type}</small>
                        <div className="cart-qty-inline">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((c) =>
                                    c.product.id === item.product.id
                                      ? { ...c, quantity: c.quantity - 1 }
                                      : c
                                  )
                                  .filter((c) => c.quantity > 0)
                              )
                            }
                          >
                            <Minus size={11} />
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.product.id === item.product.id
                                    ? { ...c, quantity: c.quantity + 1 }
                                    : c
                                )
                              )
                            }
                          >
                            <Plus size={11} />
                          </button>
                        </div>
                      </div>
                      <strong>{money(item.product.price * item.quantity)}</strong>
                      <button
                        onClick={() =>
                          setCart((prev) => prev.filter((c) => c.product.id !== item.product.id))
                        }
                        aria-label="ลบสินค้า"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="cart-total-row">
                  <span>ยอดรวมทั้งหมด</span>
                  <b>{money(totalCartPrice)}</b>
                </div>
                <button
                  className="primary-button form-submit"
                  onClick={() => {
                    const first = cart[0];
                    setCartOpen(false);
                    if (first) {
                      openBuyModal(first.product, first.quantity);
                      setCart((prev) => prev.slice(1));
                    }
                  }}
                >
                  ดำเนินการสั่งซื้อและแพ็กสินค้า <ArrowRight size={15} />
                </button>
              </>
            )}
          </section>
        </div>
      )}

      <OrderCheckoutModal
        product={checkoutProduct}
        initialQuantity={checkoutQty}
        walletBalance={walletBalance}
        onClose={() => setCheckoutProduct(null)}
        onOrderCreated={handleOrderCreated}
        onViewOrders={() => switchView("orders")}
      />

      {selectedOrder && (
        <div className="checkout-scrim" onClick={() => setSelectedOrder(null)}>
          <motion.div
            className="order-detail-modal"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="checkout-header">
              <div className="checkout-header-title">
                <span className="checkout-eyebrow">รายละเอียดคำสั่งซื้อ</span>
                <h2>ออเดอร์ #{selectedOrder.id}</h2>
              </div>
              <button className="icon-button" onClick={() => setSelectedOrder(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="order-detail-body">
              <div className="delivered-summary-card">
                <ProductArtwork
                  productId={selectedOrder.productId}
                  tone={selectedOrder.productTone}
                  size="thumb"
                />
                <div className="delivered-summary-info">
                  <b>{selectedOrder.productTitle}</b>
                  <small>
                    จำนวน {selectedOrder.quantity} ชิ้น · {money(selectedOrder.amount)}
                  </small>
                  <small className="delivered-target">บัญชีปลายทาง: {selectedOrder.targetAccount}</small>
                </div>
                <span
                  className={`status-chip ${selectedOrder.status === "completed" ? "status-done" : "status-processing"}`}
                >
                  <span />
                  {selectedOrder.status === "completed" ? "จัดส่งสำเร็จ" : "กำลังจัดเตรียมสินค้า"}
                </span>
              </div>

              <div className="order-detail-meta">
                <div>
                  <span>วันที่ทำรายการ</span>
                  <b>{selectedOrder.date}</b>
                </div>
                <div>
                  <span>ช่องทางชำระเงิน</span>
                  <b>{selectedOrder.paymentMethod}</b>
                </div>
                <div>
                  <span>รายละเอียดแพ็ก</span>
                  <b>{selectedOrder.note}</b>
                </div>
              </div>

              {selectedOrder.digitalCode && (
                <div className="digital-code-box">
                  <span className="code-box-label">รหัสโค้ดสินค้า</span>
                  <div className="code-box-row">
                    <code>{selectedOrder.digitalCode}</code>
                    <button
                      type="button"
                      className="copy-code-btn"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedOrder.digitalCode || "").catch(() => {});
                        setCopiedOrderCode(true);
                        sound.playClick();
                        window.setTimeout(() => setCopiedOrderCode(false), 2000);
                      }}
                    >
                      {copiedOrderCode ? <Check size={14} /> : <Copy size={14} />}
                      <span>{copiedOrderCode ? "คัดลอกแล้ว" : "คัดลอก"}</span>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                className="primary-button form-submit"
                onClick={() => setSelectedOrder(null)}
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
