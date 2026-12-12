import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  ArrowDownLeft,
  ArrowRight,
  BadgeCheck,
  ChevronDown,
  CircleHelp,
  Clock3,
  Gamepad2,
  Gift,
  Headphones,
  Menu,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Wallet,
  X,
  Zap,
} from "lucide-react";

type View = "store" | "game-topup" | "wallet" | "mini-games" | "orders";
type Product = { id: number; title: string; type: string; category: string; price: number; oldPrice?: number; tone: string; icon: string; badge?: string; sold: string };
type RpsChoice = "rock" | "paper" | "scissors";

const rpsChoices: { id: RpsChoice; label: string; icon: string }[] = [
  { id: "rock", label: "ค้อน", icon: "✊" },
  { id: "paper", label: "กระดาษ", icon: "✋" },
  { id: "scissors", label: "กรรไกร", icon: "✌️" },
];

const products: Product[] = [
  { id: 1, title: "Mobile Legends Diamonds", type: "86 Diamonds · ส่งอัตโนมัติ", category: "เติมเกม", price: 49, oldPrice: 59, tone: "mint", icon: "✦", badge: "ขายดี", sold: "1.2k+" },
  { id: 2, title: "Riot Points", type: "575 RP · Global", category: "บัตรเติมเงิน", price: 189, tone: "coral", icon: "◈", badge: "ยอดนิยม", sold: "860+" },
  { id: 3, title: "Free Fire Diamonds", type: "100 Diamonds", category: "เติมเกม", price: 35, oldPrice: 39, tone: "amber", icon: "◆", sold: "740+" },
  { id: 4, title: "Steam Wallet Code", type: "฿100 · Thailand", category: "บัตรเติมเงิน", price: 100, tone: "blue", icon: "S", badge: "พร้อมส่ง", sold: "520+" },
  { id: 5, title: "Roblox Digital Credit", type: "400 Robux · DEMO", category: "โค้ดดิจิทัล", price: 149, tone: "lavender", icon: "⬡", sold: "390+" },
  { id: 6, title: "PUBG Mobile UC", type: "60 UC · Global", category: "เติมเกม", price: 39, tone: "sand", icon: "▣", sold: "310+" },
];
const categories = ["ทั้งหมด", "เติมเกม", "บัตรเติมเงิน", "โค้ดดิจิทัล"];
const topupHistory = [
  { id: "TP-240612-018", channel: "TrueMoney Gift (DEMO)", amount: "฿300.00", date: "วันนี้ · 14:32", status: "รอดำเนินการ (DEMO)" },
  { id: "TP-240611-104", channel: "รายการตัวอย่าง", amount: "฿150.00", date: "11 ธ.ค. 2026", status: "ข้อมูลตัวอย่าง" },
];

function money(value: number) {
  return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", maximumFractionDigits: 0 }).format(value);
}

function Brand() {
  return <span className="brand-lockup"><span className="brand-symbol"><span /></span><span>Blue<span className="brand-blue">Arc</span></span></span>;
}

function DemoBadge({ small = false }: { small?: boolean }) {
  return <span className={`demo-badge ${small ? "demo-badge-small" : ""}`}><span className="demo-dot" /> DEMO</span>;
}

export default function Home() {
  const [view, setView] = useState<View>("store");
  const [category, setCategory] = useState("ทั้งหมด");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Product[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const [giftLink, setGiftLink] = useState("");
  const [topupRef, setTopupRef] = useState("");
  const [playerId, setPlayerId] = useState("");
  const [playerServer, setPlayerServer] = useState("");
  const [game, setGame] = useState("Mobile Legends");
  const [pack, setPack] = useState("86 Diamonds · ฿49");
  const [gameRef, setGameRef] = useState("");
  const [spinResult, setSpinResult] = useState("");
  const [coinResult, setCoinResult] = useState("");
  const [wheelPhase, setWheelPhase] = useState<"idle" | "spinning" | "revealed">("idle");
  const [coinPhase, setCoinPhase] = useState<"idle" | "flipping" | "revealed">("idle");
  const [coinChoice, setCoinChoice] = useState("");
  const [chestPhase, setChestPhase] = useState<"idle" | "opening" | "revealed">("idle");
  const [chestResult, setChestResult] = useState("");
  const [rpsPhase, setRpsPhase] = useState<"idle" | "countdown" | "revealed">("idle");
  const [rpsCountdown, setRpsCountdown] = useState(3);
  const [rpsPlayerChoice, setRpsPlayerChoice] = useState<RpsChoice | "">("");
  const [rpsComputerChoice, setRpsComputerChoice] = useState<RpsChoice | "">("");
  const [rpsResult, setRpsResult] = useState("");
  const [rpsVerdict, setRpsVerdict] = useState<"win" | "draw" | "lose" | "">("");
  const [orderDetail, setOrderDetail] = useState("");
  const gameTimers = useRef<number[]>([]);

  const cancelGameTimers = () => {
    gameTimers.current.forEach((timer) => window.clearTimeout(timer));
    gameTimers.current = [];
  };
  const scheduleGame = (callback: () => void, delay: number) => {
    const timer = window.setTimeout(() => {
      gameTimers.current = gameTimers.current.filter((item) => item !== timer);
      callback();
    }, delay);
    gameTimers.current.push(timer);
  };
  useEffect(() => () => gameTimers.current.forEach((timer) => window.clearTimeout(timer)), []);

  const playWheel = () => {
    if (wheelPhase === "spinning") return;
    setWheelPhase("spinning");
    setSpinResult("");
    scheduleGame(() => {
      setSpinResult(["ได้สติกเกอร์ BlueArc (DEMO)", "ได้แต้มตัวอย่าง +1 (ไม่มีมูลค่า)", "ลองใหม่อีกครั้ง (DEMO)"][Math.floor(Math.random() * 3)]);
      setWheelPhase("revealed");
    }, 3100);
  };
  const flipCoin = (choice: "หัว" | "ก้อย") => {
    if (coinPhase === "flipping") return;
    setCoinChoice(choice);
    setCoinResult("");
    setCoinPhase("flipping");
    scheduleGame(() => {
      const result = Math.random() < 0.5 ? "หัว" : "ก้อย";
      setCoinResult(`${result} · ${result === choice ? "ทายถูก!" : "รอบนี้ยังไม่ใช่"} (ผล DEMO)`);
      setCoinPhase("revealed");
    }, 1900);
  };
  const openChest = () => {
    if (chestPhase === "opening") return;
    setChestResult("");
    setChestPhase("opening");
    scheduleGame(() => {
      setChestResult(["ปลดล็อกกรอบโปรไฟล์ตัวอย่าง", "เจอไอคอนพิเศษ DEMO", "กล่องว่างเปล่า · ลองใหม่ได้"][Math.floor(Math.random() * 3)]);
      setChestPhase("revealed");
    }, 1800);
  };
  const playRps = (choice: RpsChoice) => {
    if (rpsPhase === "countdown") return;
    setRpsPlayerChoice(choice);
    setRpsComputerChoice("");
    setRpsResult("");
    setRpsVerdict("");
    setRpsCountdown(3);
    setRpsPhase("countdown");
    scheduleGame(() => setRpsCountdown(2), 750);
    scheduleGame(() => setRpsCountdown(1), 1500);
    scheduleGame(() => {
      const opponent = rpsChoices[Math.floor(Math.random() * rpsChoices.length)].id;
      const won = (choice === "rock" && opponent === "scissors") || (choice === "paper" && opponent === "rock") || (choice === "scissors" && opponent === "paper");
      const draw = choice === opponent;
      setRpsComputerChoice(opponent);
      setRpsVerdict(draw ? "draw" : won ? "win" : "lose");
      setRpsResult(draw ? "เสมอกัน! ขออีกตาไหม?" : won ? "เยี่ยมเลย คุณชนะรอบนี้!" : "รอบนี้คู่แข่งชนะ ลองใหม่ได้!");
      setRpsPhase("revealed");
    }, 2250);
  };

  const visibleProducts = useMemo(() => products.filter((product) => {
    const matchesCategory = category === "ทั้งหมด" || product.category === category;
    const matchesSearch = `${product.title} ${product.type}`.toLowerCase().includes(search.toLowerCase());
    return matchesCategory && matchesSearch;
  }), [category, search]);

  const notify = (message: string) => setNotice(message);
  const addToCart = (product: Product) => {
    setCart((previous) => [...previous, product]);
    notify(`เพิ่ม ${product.title} ลงตะกร้าแล้ว · ข้อมูล DEMO`);
  };
  const buyNow = (product: Product) => {
    const orderRef = `BA-DEMO-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    notify(`เริ่มสั่งซื้อ ${product.title} · ${orderRef} · DEMO เท่านั้น ไม่มีการชำระเงินจริง`);
  };
  const submitGift = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!giftLink.trim()) return;
    setTopupRef(`DEMO-${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
    notify("สร้างคำขอตัวอย่างแล้ว — ไม่ได้ติดต่อ TrueMoney และยอดเงินไม่เปลี่ยน");
  };
  const submitGameTopup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!playerId.trim()) return;
    setGameRef(`GAME-DEMO-${Math.random().toString(36).slice(2, 7).toUpperCase()}`);
    notify("บันทึกตัวอย่างเป็นสถานะรอดำเนินการ — ไม่มีการเรียก API เติมเกม");
  };
  const total = cart.reduce((sum, item) => sum + item.price, 0);

  const switchView = (next: View) => {
    cancelGameTimers();
    setWheelPhase("idle");
    setSpinResult("");
    setCoinPhase("idle");
    setCoinChoice("");
    setCoinResult("");
    setChestPhase("idle");
    setChestResult("");
    setRpsPhase("idle");
    setRpsCountdown(3);
    setRpsPlayerChoice("");
    setRpsComputerChoice("");
    setRpsResult("");
    setRpsVerdict("");
    setView(next);
    setMobileMenu(false);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="store-app">
      <div className="topline"><span><Sparkles size={13} /> ร้านดิจิทัลสำหรับเกมเมอร์</span><span className="topline-message">ส่งสินค้าอัตโนมัติ · มีทีมช่วยดูแล</span><DemoBadge small /></div>
      <header className="store-header">
        <div className="header-inner">
          <Link href="/" className="brand-link" onClick={() => switchView("store")}><Brand /></Link>
          <nav className={`main-nav ${mobileMenu ? "nav-open" : ""}`} aria-label="เมนูหลัก">
            <button className={view === "store" ? "nav-item active" : "nav-item"} onClick={() => switchView("store")}>หน้าร้าน</button>
            <button className={view === "game-topup" ? "nav-item active" : "nav-item"} onClick={() => switchView("game-topup")}>เติมเกม</button>
            <button className={view === "wallet" ? "nav-item active" : "nav-item"} onClick={() => switchView("wallet")}>เติมเงิน</button>
            <button className={view === "mini-games" ? "nav-item active" : "nav-item"} onClick={() => switchView("mini-games")}>มินิเกม</button>
            <button className={view === "orders" ? "nav-item active" : "nav-item"} onClick={() => switchView("orders")}>คำสั่งซื้อ</button>
          </nav>
          <div className="header-actions">
            <button className="balance-pill" onClick={() => switchView("wallet")}><Wallet size={16} /><span>฿1,250</span><span className="balance-demo">DEMO</span></button>
            <button className="icon-button cart-button" aria-label="เปิดตะกร้า" onClick={() => setCartOpen(true)}><ShoppingCart size={19} /><span>{cart.length}</span></button>
            <Link href="/admin" className="admin-link"><span className="admin-avatar">A</span><span>หลังบ้าน</span><ChevronDown size={14} /></Link>
            <button className="icon-button menu-button" aria-label="เปิดเมนู" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={21} /> : <Menu size={21} />}</button>
          </div>
        </div>
      </header>

      <div className="demo-ribbon"><div className="content-width demo-ribbon-inner"><span className="demo-ribbon-icon"><ShieldCheck size={15} /></span><span><b>โหมดสาธิต:</b> ข้อมูลและยอดเงินเป็นตัวอย่าง ปุ่มเติมเงิน/เติมเกมไม่ติดต่อผู้ให้บริการและไม่ทำธุรกรรมจริง</span><button onClick={() => notify("ระบบตัวอย่างเท่านั้น — ไม่มีการเชื่อมต่อ provider")}>รายละเอียด <ArrowRight size={13} /></button></div></div>

      {notice && <div className="toast-note" role="status"><BadgeCheck size={17} />{notice}<button onClick={() => setNotice("")} aria-label="ปิดข้อความ"><X size={16} /></button></div>}

      <main className="content-width main-content">
        {view === "store" && <>
          <section className="hero-panel">
            <div className="hero-copy">
              <span className="hero-kicker"><span className="kicker-line" /> BLUEARC DIGITAL STORE</span>
              <h1>เกมโปรด<br /><span>เติมได้ในไม่กี่คลิก</span></h1>
              <p>รวมไอเทม โค้ดดิจิทัล และบริการเติมเกมไว้ในที่เดียว<br className="desktop-break" /> เลือกง่าย เช็กสถานะได้ตลอด</p>
              <div className="hero-actions"><button className="primary-button" onClick={() => switchView("game-topup")}>เลือกเกมที่ต้องการ <ArrowRight size={17} /></button><button className="hero-secondary" onClick={() => switchView("mini-games")}>ลองมินิเกม <Gamepad2 size={16} /></button></div>
              <div className="hero-trust"><span><ShieldCheck size={15} /> ระบบปลอดภัย</span><span><Zap size={15} /> จัดส่งไว</span><span><Headphones size={15} /> มีทีมดูแล</span></div>
            </div>
            <div className="hero-art" aria-hidden="true"><div className="hero-art-glow" /><div className="hero-floating-card"><span className="floating-card-icon"><Gamepad2 size={19} /></span><span><b>เติมเกมสะดวก</b><small>ข้อมูลตัวอย่าง · DEMO</small></span><span className="floating-arrow"><ArrowRight size={16} /></span></div></div>
            <div className="hero-index"><span>01</span><span className="hero-index-line" /><span>03</span></div>
          </section>

          <section className="quick-services" aria-label="บริการร้าน">
            <button onClick={() => switchView("game-topup")} className="service-card"><span className="service-icon service-cyan"><Gamepad2 size={20} /></span><span><b>เติมเกม</b><small>เลือกเกมและแพ็กที่ใช่</small></span><ArrowRight size={16} className="service-arrow" /></button>
            <button onClick={() => switchView("wallet")} className="service-card"><span className="service-icon service-purple"><Gift size={20} /></span><span><b>TrueMoney อั่งเปา</b><small>ดูขั้นตอนเติมเงิน DEMO</small></span><ArrowRight size={16} className="service-arrow" /></button>
            <button onClick={() => switchView("orders")} className="service-card"><span className="service-icon service-green"><PackageCheck size={20} /></span><span><b>ติดตามรายการ</b><small>ดูสถานะคำสั่งซื้อ</small></span><ArrowRight size={16} className="service-arrow" /></button>
          </section>

          <section className="section-block product-section">
            <div className="section-heading"><div><span className="section-eyebrow">คัดมาให้แล้ว</span><h2>สินค้าแนะนำ <span className="heading-dot">.</span></h2><p>ไอเทมยอดนิยมที่เกมเมอร์เลือกบ่อย</p></div><button className="text-link" onClick={() => { setCategory("ทั้งหมด"); setSearch(""); }}>ดูสินค้าทั้งหมด <ArrowRight size={15} /></button></div>
            <div className="filter-row"><div className="category-tabs">{categories.map((item) => <button key={item} className={category === item ? "category-chip selected" : "category-chip"} onClick={() => setCategory(item)}>{item}</button>)}</div><label className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ค้นหาสินค้า..." /><kbd>⌘ K</kbd></label></div>
            <div className="product-grid">{visibleProducts.map((product) => <article className="product-card" key={product.id}>
              <div className={`product-art ${product.tone}`}><span className="product-art-shape shape-one" /><span className="product-art-shape shape-two" /><span className="product-glyph">{product.icon}</span>{product.badge && <span className="product-badge">{product.badge}</span>}<DemoBadge small /></div>
              <div className="product-info"><span className="product-type">{product.category} <span className="type-dot">·</span> {product.sold} ขายแล้ว</span><h3>{product.title}</h3><p>{product.type}</p><div className="product-bottom"><div><strong>{money(product.price)}</strong>{product.oldPrice && <del>{money(product.oldPrice)}</del>}</div></div><div className="product-action-row"><button className="buy-now-button" onClick={() => buyNow(product)}>สั่งซื้อเลย <ArrowRight size={14} /></button><button className="add-button" aria-label={`เพิ่ม ${product.title} ลงตะกร้า`} onClick={() => addToCart(product)}><Plus size={17} /></button></div></div>
            </article>)}</div>
            {visibleProducts.length === 0 && <div className="empty-state"><Search size={23} /><b>ไม่พบสินค้าที่ค้นหา</b><span>ลองเปลี่ยนคำค้นหาหรือหมวดหมู่</span></div>}
          </section>

          <section className="promo-strip"><div className="promo-icon"><Gift size={22} /></div><div><span>สิทธิพิเศษสำหรับสมาชิก</span><h3>สะสมแต้มทุกออเดอร์</h3><p>ฟีเจอร์ wallet และโบนัสจะแสดงตัวอย่างในโหมด DEMO</p></div><button onClick={() => switchView("wallet")} className="promo-button">ดู Wallet <ArrowRight size={15} /></button><div className="promo-decoration">✦</div></section>
          <section className="trust-row"><div><ShieldCheck size={18} /><span><b>จ่ายอย่างมั่นใจ</b><small>ระบบตัวอย่าง ไม่ตัดเงินจริง</small></span></div><div><Zap size={18} /><span><b>จัดส่งอัตโนมัติ</b><small>แสดงขั้นตอนการส่งมอบ</small></span></div><div><CircleHelp size={18} /><span><b>ช่วยเหลือได้เสมอ</b><small>ช่องทางติดต่อเตรียมเชื่อมต่อ</small></span></div></section>
        </>}

        {view === "game-topup" && <section className="inner-page">
          <div className="breadcrumb">หน้าร้าน <span>/</span> เติมเกม</div><div className="page-title-row"><div><span className="section-eyebrow">GAME TOP-UP</span><h1>เติมเกมโปรดของคุณ</h1><p>เลือกเกม กรอกข้อมูลผู้เล่น และเลือกแพ็กเกจที่ต้องการ</p></div><DemoBadge /></div>
          <div className="split-layout"><div className="form-panel"><form onSubmit={submitGameTopup}>
            <div className="form-step"><span>01</span><div><h3>เลือกเกม</h3><p>แค็ตตาล็อกนี้เป็นข้อมูลตัวอย่าง</p></div></div>
            <label className="field-label">เกมที่ต้องการเติม<select value={game} onChange={(event) => setGame(event.target.value)}><option>Mobile Legends</option><option>Free Fire</option><option>PUBG Mobile</option><option>Riot Points</option><option>Genshin Impact</option></select></label>
            <div className="form-step step-spaced"><span>02</span><div><h3>ข้อมูลผู้เล่น</h3><p>ตรวจสอบ ID ให้ถูกต้องก่อนส่งคำขอ</p></div></div>
            <div className="field-grid"><label className="field-label">Player ID<input required value={playerId} onChange={(event) => setPlayerId(event.target.value)} placeholder="เช่น 123456789" /></label><label className="field-label">Server / Zone<input value={playerServer} onChange={(event) => setPlayerServer(event.target.value)} placeholder="เช่น 2001" /></label></div>
            <div className="form-step step-spaced"><span>03</span><div><h3>เลือกแพ็กเกจ</h3><p>ราคาในหน้านี้เป็นตัวอย่างเท่านั้น</p></div></div>
            <label className="field-label">แพ็กเกจ<select value={pack} onChange={(event) => setPack(event.target.value)}><option>86 Diamonds · ฿49</option><option>172 Diamonds · ฿95</option><option>257 Diamonds · ฿139</option><option>Weekly Pass · ฿89</option></select></label>
            <div className="form-price-row"><span>ยอดรวมตัวอย่าง</span><b>{pack.includes("95") ? "฿95" : pack.includes("139") ? "฿139" : pack.includes("89") ? "฿89" : "฿49"}</b></div>
            <button className="primary-button form-submit" type="submit">ส่งคำขอเติมเกม DEMO <ArrowRight size={17} /></button>
            <p className="form-footnote"><ShieldCheck size={14} /> ไม่มีการเรียก API หรือเติมเข้าบัญชีเกมจริง</p>
          </form></div><aside className="side-info-card"><div className="side-info-icon"><Gamepad2 size={22} /></div><h3>ก่อนส่งคำขอ</h3><ul><li>ข้อมูล Player ID และ Server เป็นตัวอย่างสำหรับทดสอบฟอร์ม</li><li>รายการจะถูกสร้างเป็นสถานะรอดำเนินการ DEMO เท่านั้น</li><li>ไม่มีการหัก wallet และไม่มีการส่งข้อมูลไปยังผู้ให้บริการ</li></ul><div className="provider-status"><span className="status-dot gray" /> API Provider <b>ยังไม่เชื่อมต่อ</b></div></aside></div>
          {gameRef && <div className="result-card"><span className="result-icon"><Clock3 size={18} /></span><div><b>คำขอตัวอย่างถูกสร้างแล้ว</b><p>เลขอ้างอิง {gameRef} · {game} · สถานะ: รอดำเนินการ (DEMO)</p></div><DemoBadge small /></div>}
        </section>}

        {view === "wallet" && <section className="inner-page">
          <div className="breadcrumb">หน้าร้าน <span>/</span> Wallet</div><div className="page-title-row"><div><span className="section-eyebrow">MY WALLET</span><h1>กระเป๋าเงินของฉัน</h1><p>ดูยอดและรายการตัวอย่างสำหรับทดสอบประสบการณ์ใช้งาน</p></div><DemoBadge /></div>
          <div className="wallet-hero-card"><div><span className="wallet-label"><Wallet size={15} /> ยอดคงเหลือตัวอย่าง <DemoBadge small /></span><div className="wallet-total">฿1,250<span>.00</span></div><p>ยอดนี้เป็นข้อมูล DEMO ไม่ได้บันทึกหรือใช้ชำระเงินจริง</p></div><div className="wallet-card-art"><span className="wallet-orbit orbit-a" /><span className="wallet-orbit orbit-b" /><span className="wallet-mark">BA</span><span className="wallet-card-label">BLUEARC · DEMO WALLET</span></div></div>
          <div className="wallet-columns"><div className="form-panel"><div className="panel-title"><div><h2>เติมเงินผ่าน TrueMoney อั่งเปา</h2><p>เตรียมจุดเชื่อมต่อไว้สำหรับ API ในอนาคต</p></div><span className="channel-icon"><Gift size={18} /></span></div>
            <div className="channel-selector"><button className="channel-option selected"><span className="channel-dot tm-dot">T</span><span><b>TrueMoney Gift</b><small>อั่งเปา · DEMO</small></span><span className="radio-mark" /></button><button className="channel-option disabled" onClick={() => notify("ช่องทางนี้ยังไม่เปิดใช้ใน DEMO") }><span className="channel-dot qr-dot">▦</span><span><b>ช่องทางอื่น</b><small>เตรียมเชื่อมต่อภายหลัง</small></span><span className="coming-soon">เร็ว ๆ นี้</span></button></div>
            <form onSubmit={submitGift}><label className="field-label">ลิงก์ซองของขวัญ (ตัวอย่าง)<input required value={giftLink} onChange={(event) => setGiftLink(event.target.value)} placeholder="https://gift.truemoney.com/..." /></label><label className="field-label">จำนวนเงินที่ต้องการแสดง<input type="number" min="1" placeholder="เช่น 100" /></label><button className="primary-button form-submit" type="submit">จำลองส่งคำขอ <ArrowRight size={17} /></button></form>
            <div className="warning-note"><ShieldCheck size={17} /><span>เดโมเท่านั้น: ไม่ตรวจลิงก์ ไม่เรียก TrueMoney และไม่เพิ่มยอด Wallet</span></div>
          </div><div className="history-panel"><div className="panel-title"><div><h2>ประวัติ Wallet</h2><p>รายการตัวอย่างล่าสุด</p></div><button className="icon-button small-icon" onClick={() => notify("รีเฟรชข้อมูลตัวอย่างแล้ว")}><ArrowDownLeft size={16} /></button></div><div className="wallet-history-list">{topupHistory.map((item) => <div className="history-item" key={item.id}><span className="history-icon"><ArrowDownLeft size={17} /></span><span className="history-copy"><b>{item.channel}</b><small>{item.id} · {item.date}</small><small className="pending-text">{item.status}</small></span><strong>{item.amount}</strong></div>)}</div><button className="history-link" onClick={() => notify("แสดงประวัติตัวอย่างทั้งหมดแล้ว")}>ดูประวัติทั้งหมด <ArrowRight size={14} /></button></div></div>
          {topupRef && <div className="result-card"><span className="result-icon"><Clock3 size={18} /></span><div><b>สร้างคำขอตัวอย่างแล้ว</b><p>เลขอ้างอิง {topupRef} · สถานะ: รอดำเนินการ (DEMO) · ยอดคงเหลือไม่เปลี่ยน</p></div><DemoBadge small /></div>}
        </section>}

        {view === "mini-games" && <section className="inner-page">
          <div className="breadcrumb">หน้าร้าน <span>/</span> มินิเกม</div><div className="page-title-row"><div><span className="section-eyebrow">PLAYGROUND</span><h1>มินิเกมสนุก ๆ</h1><p>ทดลองประสบการณ์เกมแบบไม่มีค่าเล่นและไม่มีรางวัลเงินจริง</p></div><DemoBadge /></div>
          <div className="game-warning"><ShieldCheck size={18} /><span>มินิเกมนี้เป็นการจำลองเพื่อดู UI เท่านั้น ไม่หัก Wallet ไม่ได้สุ่มรางวัลจริง และไม่มีมูลค่าแลกเปลี่ยน</span></div>
          <div className="minigame-grid">
            <article className="minigame-card wheel-card"><div className="minigame-card-top"><span className="mini-kicker">01 · LUCKY WHEEL</span><DemoBadge small /></div><div className={`wheel-visual ${wheelPhase === "spinning" ? "is-spinning" : ""}`}><div className="wheel-center">BA</div><span>✦</span><span>+1</span><span>☆</span><span>TRY</span><span>✧</span><span>+0</span></div><h2>วงล้อสีฟ้า</h2><p>วงล้อสาธิต · ผลลัพธ์ไม่มีมูลค่า</p><div className="odds-note">{wheelPhase === "spinning" ? "กำลังหมุน... ลุ้นผลอีกนิด" : "ตัวอย่างผลลัพธ์: สติกเกอร์ · แต้ม DEMO · ลองใหม่"}</div><button className="game-play-button game-play-wheel" disabled={wheelPhase === "spinning"} onClick={playWheel}>{wheelPhase === "spinning" ? "วงล้อกำลังหมุน" : "หมุนวงล้อ DEMO"} <ArrowRight size={15} /></button>{spinResult && <div className="game-result reveal-pop" role="status"><Sparkles size={15} /> ผลตัวอย่าง: {spinResult}</div>}</article>
            <article className="minigame-card coin-card"><div className="minigame-card-top"><span className="mini-kicker">02 · COIN FLIP</span><DemoBadge small /></div><div className={`coin-visual ${coinPhase === "flipping" ? "is-flipping" : ""} ${coinPhase === "revealed" ? "coin-revealed" : ""}`}><span>{coinPhase === "revealed" ? (coinResult.startsWith("หัว") ? "หัว" : "ก้อย") : "✦"}</span></div><h2>โยนเหรียญ</h2><p>{coinChoice ? `คุณเลือก ${coinChoice} · รอผลเหรียญ...` : "เลือกหัวหรือก้อย แล้วลุ้นพร้อมกัน"}</p><div className="coin-actions"><button className="game-choice-head" disabled={coinPhase === "flipping"} onClick={() => flipCoin("หัว")}>เลือกหัว</button><button className="game-choice-tail" disabled={coinPhase === "flipping"} onClick={() => flipCoin("ก้อย")}>เลือกก้อย</button></div>{coinResult && <div className="game-result reveal-pop" role="status"><Sparkles size={15} /> {coinResult}</div>}<div className="odds-note">โอกาสตัวอย่าง 50/50 · ไม่มีค่าเล่นหรือเงินรางวัล</div></article>
            <article className="minigame-card chest-card"><div className="minigame-card-top"><span className="mini-kicker">03 · MYSTERY CHEST</span><DemoBadge small /></div><div className={`chest-visual ${chestPhase === "opening" ? "is-opening" : ""} ${chestPhase === "revealed" ? "chest-revealed" : ""}`}><Gift size={38} /><span className="chest-spark chest-spark-one">✦</span><span className="chest-spark chest-spark-two">✧</span></div><h2>กล่องปริศนา</h2><p>{chestPhase === "opening" ? "ฝากความหวังไว้กับกล่อง..." : "เปิดกล่อง ลุ้นดูของตกแต่งตัวอย่าง"}</p><div className="chest-prizes"><span>ไอคอนพิเศษ</span><span>ป้ายโปรไฟล์</span><span>ของตกแต่ง</span></div><button className="game-play-button game-play-chest" disabled={chestPhase === "opening"} onClick={openChest}>{chestPhase === "opening" ? "กำลังเปิดกล่อง..." : "เปิดกล่อง DEMO"} <ArrowRight size={15} /></button>{chestResult && <div className="game-result reveal-pop" role="status"><Sparkles size={15} /> {chestResult}</div>}</article>
            <article className="minigame-card rps-card"><div className="minigame-card-top"><span className="mini-kicker">04 · ROCK PAPER SCISSORS</span><DemoBadge small /></div><div className={`rps-stage ${rpsPhase === "countdown" ? "rps-stage-countdown" : ""} ${rpsPhase === "revealed" ? `rps-stage-${rpsVerdict}` : ""}`} aria-live="polite"><div className="rps-player"><span className="rps-player-label">คุณ</span><span className={`rps-hand ${rpsPhase === "countdown" ? "rps-hand-shake" : ""}`}>{rpsPhase === "revealed" ? rpsChoices.find((item) => item.id === rpsPlayerChoice)?.icon : "✊"}</span></div><span className="rps-versus">{rpsPhase === "countdown" ? rpsCountdown : "VS"}</span><div className="rps-player"><span className="rps-player-label">BlueBot</span><span className={`rps-hand ${rpsPhase === "countdown" ? "rps-hand-shake rps-hand-delay" : ""}`}>{rpsPhase === "revealed" ? rpsChoices.find((item) => item.id === rpsComputerChoice)?.icon : "?"}</span></div></div><h2>เป่ายิ้งฉุบ</h2><p>{rpsPhase === "countdown" ? "ตั้งท่าไว้... พร้อมแล้วออกพร้อมกัน!" : "เลือกมือ แล้วรอจังหวะเปิดผลพร้อมคู่แข่ง"}</p><div className="rps-choice-row">{rpsChoices.map((item) => <button key={item.id} className={`rps-choice-button rps-choice-${item.id}`} disabled={rpsPhase === "countdown"} onClick={() => playRps(item.id)} aria-label={`เลือก${item.label}`}><span>{item.icon}</span><small>{item.label}</small></button>)}</div>{rpsPhase === "countdown" && <div className="rps-countdown-caption">เป่ายิ้งฉุบ... {rpsCountdown}</div>}{rpsResult && <div className={`rps-result rps-result-${rpsVerdict} reveal-pop`} role="status"><Sparkles size={16} /> {rpsResult}</div>}<div className="odds-note">เล่นฟรี · ไม่มีเดิมพัน ไม่มีเงินหรือรางวัลจริง</div></article>
          </div>
          <div className="guarantee-row"><div className="guarantee-icon"><BadgeCheck size={20} /></div><div><b>ระบบรางวัลสะสม (ตัวอย่าง)</b><p>แสดงความคืบหน้า milestone แบบ DEMO · 2 จาก 5 รอบ</p></div><div className="guarantee-progress"><span style={{ width: "40%" }} /></div><DemoBadge small /></div>
        </section>}

        {view === "orders" && <section className="inner-page"><div className="breadcrumb">หน้าร้าน <span>/</span> คำสั่งซื้อ</div><div className="page-title-row"><div><span className="section-eyebrow">ORDER HISTORY</span><h1>รายการของฉัน</h1><p>ติดตามสถานะคำสั่งซื้อและรายการเติมตัวอย่าง</p></div><DemoBadge /></div><div className="orders-panel"><div className="orders-toolbar"><div className="category-tabs"><button className="category-chip selected">ทั้งหมด <span>3</span></button><button className="category-chip">กำลังดำเนินการ</button><button className="category-chip">สำเร็จ</button></div><button className="outline-button compact" onClick={() => notify("รีเฟรชรายการตัวอย่างแล้ว")}>รีเฟรช <ArrowDownLeft size={15} /></button></div><div className="order-table-wrap"><table className="order-table"><thead><tr><th>เลขที่รายการ</th><th>รายการ</th><th>วันที่</th><th>ยอดรวม</th><th>สถานะ</th><th /></tr></thead><tbody><tr><td><b>BA-261212-0042</b><small>DEMO</small></td><td><span className="order-product-icon">✦</span> Mobile Legends Diamonds</td><td>12 ธ.ค. 2026</td><td>฿49.00</td><td><span className="status-chip status-processing"><span />กำลังดำเนินการ</span></td><td><button className="text-link small-link" onClick={() => setOrderDetail("BA-261212-0042")}>รายละเอียด</button></td></tr><tr><td><b>BA-261211-0038</b><small>DEMO</small></td><td><span className="order-product-icon">S</span> Steam Wallet Code</td><td>11 ธ.ค. 2026</td><td>฿100.00</td><td><span className="status-chip status-done"><span />ข้อมูลตัวอย่าง</span></td><td><button className="text-link small-link" onClick={() => setOrderDetail("BA-261211-0038")}>รายละเอียด</button></td></tr><tr><td><b>BA-261210-0027</b><small>DEMO</small></td><td><span className="order-product-icon">◆</span> Free Fire Diamonds</td><td>10 ธ.ค. 2026</td><td>฿35.00</td><td><span className="status-chip status-done"><span />ข้อมูลตัวอย่าง</span></td><td><button className="text-link small-link" onClick={() => setOrderDetail("BA-261210-0027")}>รายละเอียด</button></td></tr></tbody></table></div></div>{orderDetail && <div className="detail-box"><div><b>รายละเอียด {orderDetail}</b><p>ข้อมูลคำสั่งซื้อนี้เป็นตัวอย่าง ไม่มีการชำระเงินจริง</p></div><button className="icon-button small-icon" onClick={() => setOrderDetail("")}><X size={16} /></button></div>}</section>}
      </main>

      <footer className="store-footer"><div className="content-width footer-inner"><div><Brand /><p>ร้านดิจิทัลเพื่อเกมเมอร์ · เวอร์ชันตัวอย่าง</p></div><div className="footer-links"><button onClick={() => notify("ข้อกำหนดการใช้งานตัวอย่าง")}>ข้อกำหนด</button><button onClick={() => notify("นโยบายความเป็นส่วนตัวตัวอย่าง")}>ความเป็นส่วนตัว</button><button onClick={() => notify("ช่องทางติดต่อเตรียมเชื่อมต่อ")}>ติดต่อร้าน</button></div><span className="footer-copy">© 2026 BlueArc · DEMO</span></div></footer>

      {cartOpen && <div className="modal-scrim" onClick={() => setCartOpen(false)}><section className="cart-drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-heading"><div><span className="section-eyebrow">YOUR CART</span><h2>ตะกร้าสินค้า <span>({cart.length})</span></h2></div><button className="icon-button" onClick={() => setCartOpen(false)} aria-label="ปิดตะกร้า"><X size={19} /></button></div>{cart.length === 0 ? <div className="empty-cart"><span className="empty-cart-icon"><ShoppingBag size={23} /></span><b>ยังไม่มีสินค้าในตะกร้า</b><p>เลือกสินค้าที่สนใจ แล้วกลับมาดูได้ที่นี่</p><button className="primary-button" onClick={() => setCartOpen(false)}>เลือกสินค้า <ArrowRight size={15} /></button></div> : <><div className="cart-items">{cart.map((item, index) => <div className="cart-item" key={`${item.id}-${index}`}><span className={`cart-product-icon ${item.tone}`}>{item.icon}</span><span><b>{item.title}</b><small>{item.type}</small></span><strong>{money(item.price)}</strong><button onClick={() => setCart((previous) => previous.filter((_, itemIndex) => itemIndex !== index))} aria-label="ลบสินค้า"><X size={15} /></button></div>)}</div><div className="cart-total-row"><span>ยอดรวม (DEMO)</span><b>{money(total)}</b></div><div className="warning-note"><ShieldCheck size={16} /> ปุ่ม checkout ถูกปิดไว้ในโหมดสาธิต</div><button className="primary-button form-submit" onClick={() => { setCartOpen(false); notify("Checkout ถูกปิดไว้ — ไม่มีการชำระเงินจริง"); }}>ไปหน้าชำระเงิน DEMO <ArrowRight size={15} /></button></>}</section></div>}
    </div>
  );
}
