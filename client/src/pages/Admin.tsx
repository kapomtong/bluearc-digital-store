import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import {
  Activity, AlertCircle, BellRing, Bot, Boxes, Check, ChevronDown, CircleDollarSign,
  Crown, Dices, Gamepad2, Gift, History, ImagePlus, LayoutDashboard, LifeBuoy,
  LoaderCircle, LockKeyhole, LogIn, Package, PlugZap, RefreshCw, Search,
  Settings2, ShieldCheck, ShoppingBag, ShoppingCart, SlidersHorizontal,
  UserCog, Users, Wallet, X,
} from "lucide-react";
import { ProductManager } from "@/components/admin/ProductManager";
import { ImageCropper, type ImageCropperPreset, type ImageCropperResult } from "@/components/admin/ImageCropper";
import { bluearcApi, type AdminAuditEntry, type AdminMember, type AdminSettings, type AdminSummary, type AdminTopup, type BlueArcOrder } from "@/lib/bluearc-api";
import { parseMiniGamesConfig, parseStoreContact, type AdminMiniGame, type AdminMiniGamesConfig } from "@/lib/store-config";
import { Bell, Layers, Palette, Plus, Sparkles, Trash2 } from "lucide-react";
import { ImageUploadInput } from "@/components/admin/ImageUploadInput";
import { FinanceAndCodesPanel, NotificationsPanel, StockManagerPanel, ThemeStudioPanel, UsersAndDiscountsPanel } from "@/components/admin/AdminExtraPanels";
import { setPageLoading } from "@/components/DragonLoadingOverlay";
import { AiAssistantPanel } from "@/components/admin/AiAssistantPanel";
import { GrowthAndSupportPanel } from "@/components/admin/GrowthAndSupportPanel";
import type { BlueArcProduct } from "@/lib/bluearc-api";

type Section = "overview" | "assistant" | "growth" | "orders" | "products" | "stock" | "wallet" | "notifications" | "theme" | "mini-games" | "members" | "settings" | "media" | "audit" | "integrations" | "game-topup";
const navGroups: { group: string; items: { id: Section; label: string; icon: typeof LayoutDashboard; badge?: string }[] }[] = [
  {
    group: "ภาพรวม & ผู้ช่วย",
    items: [
      { id: "overview", label: "ภาพรวมร้าน", icon: LayoutDashboard },
      { id: "assistant", label: "ผู้ช่วย AI ร้าน", icon: Bot, badge: "AI" },
    ],
  },
  {
    group: "สินค้า & โปรโมชัน",
    items: [
      { id: "orders", label: "ออเดอร์ลูกค้า", icon: ShoppingBag },
      { id: "products", label: "สินค้า & หมวดหมู่", icon: Boxes },
      { id: "stock", label: "คลังโค้ด & สต็อก", icon: Layers },
      { id: "growth", label: "โปรโมชัน VIP & เคลม", icon: Crown, badge: "NEW" },
      { id: "mini-games", label: "มินิเกมสุ่มรางวัล", icon: Dices },
    ],
  },
  {
    group: "ลูกค้า & การเงิน",
    items: [
      { id: "members", label: "สมาชิก & ส่วนลด", icon: UserCog },
      { id: "wallet", label: "เติมเงิน & โค้ดส่วนลด", icon: Wallet },
      { id: "notifications", label: "แจ้งเตือน Discord", icon: BellRing },
    ],
  },
  {
    group: "ตกแต่ง & ระบบ",
    items: [
      { id: "theme", label: "แต่งเว็บ & ธีมสี", icon: Palette },
      { id: "media", label: "คลังรูปภาพ", icon: ImagePlus },
      { id: "settings", label: "ตั้งค่าพื้นฐาน", icon: SlidersHorizontal },
      { id: "audit", label: "ประวัติแอดมิน", icon: History },
      { id: "integrations", label: "สถานะเชื่อมต่อ", icon: PlugZap },
    ],
  },
];
const nav = navGroups.flatMap((g) => g.items);

const money = (value: number | null | undefined) => `฿${Number(value ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
};
const errorMessage = (cause: unknown) => cause instanceof Error ? cause.message : "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
const orderStatusLabel: Record<string, string> = { pending: "รอดำเนินการ", paid: "ชำระแล้ว", processing: "กำลังดำเนินการ", completed: "เสร็จสิ้น", failed: "ไม่สำเร็จ", cancelled: "ยกเลิก", refunded: "คืนเงินแล้ว" };
const topupStatusLabel: Record<string, string> = { processing: "กำลังตรวจสอบ", success: "ยืนยันสำเร็จ", error: "ไม่สำเร็จ", unknown: "ยังไม่ทราบผล" };
const editableOrderStatus = (status: string) => ["processing", "completed", "failed", "cancelled"].includes(status) ? status : "processing";

function AdminBrand() {
  return <span className="admin-brand"><span className="brand-symbol"><span /></span><span>Blue<span className="brand-blue">Arc</span></span></span>;
}

const ADMIN_CACHE_KEY = "bluearc.admin.cache.v1";
type AdminCachePayload = {
  isAdmin?: boolean;
  userName?: string;
  summary?: AdminSummary | null;
  orders?: BlueArcOrder[];
  topups?: AdminTopup[];
  members?: AdminMember[];
  audit?: AdminAuditEntry[];
  settings?: AdminSettings | null;
  adminProducts?: BlueArcProduct[];
};
function readAdminCache(): AdminCachePayload | null {
  try {
    const raw = window.localStorage.getItem(ADMIN_CACHE_KEY);
    return raw ? (JSON.parse(raw) as AdminCachePayload) : null;
  } catch { return null; }
}
function writeAdminCache(patch: Partial<AdminCachePayload>) {
  try {
    const prev = readAdminCache() || {};
    window.localStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify({ ...prev, ...patch }));
  } catch { /* ignore */ }
}
function clearAdminCache() {
  try { window.localStorage.removeItem(ADMIN_CACHE_KEY); } catch { /* ignore */ }
}

export default function Admin() {
  const readTabFromUrl = (): Section => {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get("tab") as Section | null;
  return tab && nav.some((n) => n.id === tab) ? tab : "overview";
};

  const cachedAdmin = useMemo(() => readAdminCache(), []);
  const [section, setSection] = useState<Section>(() => readTabFromUrl());

  useEffect(() => {
    const onPopState = () => {
      setSection(readTabFromUrl());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigateSection = (next: Section) => {
    setSection(next);
    setMobileNav(false);
    setNotice(null);
    setQuery("");
    if (readTabFromUrl() !== next) {
      window.history.pushState({ adminTab: next }, "", `/admin?tab=${encodeURIComponent(next)}`);
    }
  };
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState("");
  const [auth, setAuth] = useState<"checking" | "ready" | "unauthenticated" | "denied" | "error">(() => (cachedAdmin?.isAdmin ? "ready" : "checking"));
  const [userName, setUserName] = useState(() => cachedAdmin?.userName || "");
  const [summary, setSummary] = useState<AdminSummary | null>(() => cachedAdmin?.summary ?? null);
  const [orders, setOrders] = useState<BlueArcOrder[]>(() => cachedAdmin?.orders ?? []);
  const [topups, setTopups] = useState<AdminTopup[]>(() => cachedAdmin?.topups ?? []);
  const [members, setMembers] = useState<AdminMember[]>(() => cachedAdmin?.members ?? []);
  const [audit, setAudit] = useState<AdminAuditEntry[]>(() => cachedAdmin?.audit ?? []);
  const [settings, setSettings] = useState<AdminSettings | null>(() => cachedAdmin?.settings ?? null);
  const [adminProducts, setAdminProducts] = useState<BlueArcProduct[]>(() => cachedAdmin?.adminProducts ?? []);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const activeLabel = nav.find((item) => item.id === section)?.label ?? "ภาพรวม";
  const notify = (text: string, error = false) => setNotice({ text, error });

  useEffect(() => {
    setPageLoading(loading || auth === "checking");
    return () => setPageLoading(false);
  }, [loading, auth]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const retryAuth = async () => {
    setAuth("checking");
    try {
      const { user, isAdmin } = await bluearcApi.getMe();
      if (!user) setAuth("unauthenticated");
      else if (!isAdmin) setAuth("denied");
      else { setUserName(user.displayName || user.email); setAuth("ready"); }
    } catch { setAuth("error"); }
  };

  useEffect(() => {
    let cancelled = false;
    if (!cachedAdmin?.isAdmin) setAuth("checking");
    bluearcApi.getMe().then(({ user, isAdmin }) => {
      if (cancelled) return;
      if (!user) { clearAdminCache(); setAuth("unauthenticated"); return; }
      if (!isAdmin) { clearAdminCache(); setAuth("denied"); return; }
      const name = user.displayName || user.email;
      setUserName(name);
      setAuth("ready");
      writeAdminCache({ isAdmin: true, userName: name });
    }).catch(() => { if (!cancelled && !cachedAdmin?.isAdmin) setAuth("error"); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (auth !== "ready") return;
    let cancelled = false;
    const load = async () => {
      setLoadError("");
      if (["products", "game-topup"].includes(section)) { setLoading(false); return; }
      const hasCachedForSection =
        (section === "overview" && summary !== null) ||
        (section === "orders" && orders.length > 0) ||
        (section === "members" && members.length > 0) ||
        (["theme", "settings", "media", "mini-games", "integrations"].includes(section) && settings !== null) ||
        (section === "growth" && adminProducts.length > 0) ||
        (section === "stock" && settings !== null && adminProducts.length > 0) ||
        (section === "wallet" && settings !== null && topups.length > 0);
      if (!hasCachedForSection) setLoading(true);
      try {
        switch (section) {
          case "overview": { const s = await bluearcApi.admin.summary(); setSummary(s); writeAdminCache({ summary: s }); break; }
          case "growth": { const p = await bluearcApi.admin.products(); setAdminProducts(p); writeAdminCache({ adminProducts: p }); break; }
          case "orders": { const o = await bluearcApi.admin.orders(); setOrders(o); writeAdminCache({ orders: o }); break; }
          case "stock": {
            const [prods, sets] = await Promise.all([bluearcApi.admin.products(), bluearcApi.admin.settings()]);
            setAdminProducts(prods);
            setSettings(sets);
            writeAdminCache({ adminProducts: prods, settings: sets });
            break;
          }
          case "wallet": {
            const [tops, sets] = await Promise.all([bluearcApi.admin.topups(), bluearcApi.admin.settings()]);
            setTopups(tops);
            setSettings(sets);
            writeAdminCache({ topups: tops, settings: sets });
            break;
          }
          case "notifications": break;
          case "members": { const m = await bluearcApi.admin.members(); setMembers(m); writeAdminCache({ members: m }); break; }
          case "theme":
          case "settings":
          case "media":
          case "mini-games":
          case "integrations": { const st = await bluearcApi.admin.settings(); setSettings(st); writeAdminCache({ settings: st }); break; }
          case "audit": setAudit(await bluearcApi.admin.audit()); break;
        }
      } catch (cause) {
        if (!cancelled) setLoadError(errorMessage(cause));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [auth, section, reloadVersion]);

  const filteredOrders = useMemo(() => orders.filter((order) => `${order.orderNumber} ${order.email ?? ""} ${order.items.map((item) => item.title).join(" ")} ${order.status}`.toLowerCase().includes(query.toLowerCase())), [orders, query]);
  const filteredTopups = useMemo(() => topups.filter((item) => `${item.email ?? ""} ${item.status} ${item.message ?? ""} ${item.id}`.toLowerCase().includes(query.toLowerCase())), [topups, query]);
  const filteredMembers = useMemo(() => members.filter((member) => `${member.email} ${member.displayName ?? ""} ${member.userId}`.toLowerCase().includes(query.toLowerCase())), [members, query]);
  const filteredAudit = useMemo(() => audit.filter((entry) => `${entry.actorEmail ?? ""} ${entry.action} ${entry.entityType} ${entry.entityId ?? ""}`.toLowerCase().includes(query.toLowerCase())), [audit, query]);
  const refresh = () => setReloadVersion((current) => current + 1);

  if (auth === "checking") return <Gate title="กำลังตรวจสอบสิทธิ์" detail="กำลังยืนยันบัญชีและสิทธิ์ผู้ดูแลกับระบบ" busy />;
  if (auth === "unauthenticated") return <Gate title="กรุณาเข้าสู่ระบบ" detail="ต้องเข้าสู่ระบบก่อนจึงจะเปิดหลังบ้านได้" action={<Link href="/login" className="admin-export-btn"><LogIn size={15} /> ไปหน้าเข้าสู่ระบบ</Link>} />;
  if (auth === "denied") return <Gate title="ไม่มีสิทธิ์เข้าถึง" detail="บัญชีนี้ไม่ได้รับอนุญาตให้ใช้งานหลังบ้าน การอนุญาตถูกตรวจสอบจากเซิร์ฟเวอร์" />;
  if (auth === "error") return <Gate title="ตรวจสอบบัญชีไม่สำเร็จ" detail="ไม่สามารถยืนยันตัวตนกับระบบได้ จึงยังไม่โหลดข้อมูลผู้ดูแล" action={<button className="admin-export-btn" onClick={() => void retryAuth()}><RefreshCw size={14} /> ลองอีกครั้ง</button>} />;

  return <div className="admin-app admin-runtime">
    <aside className={`admin-sidebar ${mobileNav ? "admin-sidebar-open" : ""}`}>
      <div className="admin-sidebar-brand"><Link href="/" className="admin-brand-link"><AdminBrand /></Link><button className="admin-close-nav" onClick={() => setMobileNav(false)} aria-label="ปิดเมนู"><X size={18} /></button></div>
      <div className="store-switcher"><span className="store-switcher-icon">BA</span><span><b>BlueArc Store</b><small>ระบบจัดการร้าน</small></span><ChevronDown size={14} /></div>
      <nav className="admin-nav admin-nav-grouped">
        {navGroups.map((grp) => (
          <div className="admin-nav-group" key={grp.group}>
            <span className="sidebar-section-label">{grp.group}</span>
            {grp.items.map(({ id, label, icon: Icon, badge }) => (
              <button
                key={id}
                className={`admin-nav-item ${section === id ? "active" : ""}`}
                onClick={() => navigateSection(id)}
              >
                <span className="admin-nav-icon-wrap"><Icon size={16} /></span>
                <span className="admin-nav-label">{label}</span>
                {badge && <span className={`admin-nav-badge ${badge === "AI" ? "is-ai" : "is-new"}`}>{badge}</span>}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom"><Link href="/" className="admin-nav-item"><LifeBuoy size={17} /><span>กลับหน้าร้าน</span></Link><div className="admin-user-card"><span className="user-avatar">{userName.slice(0, 1).toUpperCase() || "A"}</span><span><b>{userName || "ผู้ดูแล"}</b><small>ผู้ดูแลระบบ</small></span><ShieldCheck size={16} /></div></div>
    </aside>
    {mobileNav && <button className="admin-nav-scrim" aria-label="ปิดเมนู" onClick={() => setMobileNav(false)} />}
    <main className="admin-main">
      <header className="admin-topbar"><div className="admin-top-left"><button className="admin-mobile-menu" onClick={() => setMobileNav(true)} aria-label="เปิดเมนู"><LayoutDashboard size={19} /></button><span className="admin-breadcrumb">หลังบ้าน <span>/</span> {activeLabel}</span><span className="ba-auth-pill"><i /> เชื่อมต่อบัญชีผู้ดูแลแล้ว</span></div><div className="admin-top-right"><Link href="/" className="admin-storefront-pill"><LifeBuoy size={14} /> ดูหน้าร้าน</Link><span className="top-divider" /><span className="admin-top-avatar">{userName.slice(0, 1).toUpperCase() || "A"}</span><span className="admin-top-user">{userName}</span></div></header>
      <div className="admin-content">
        {notice && (
          <div className={`admin-toast ${notice.error ? "ba-toast-error" : "ba-toast-success"}`} role="status">
            <span className="ba-toast-icon">{notice.error ? <AlertCircle size={18} /> : <Check size={18} />}</span>
            <div className="ba-toast-copy">
              <b>{notice.error ? "ทำรายการไม่สำเร็จ" : "ดำเนินการสำเร็จ"}</b>
              <span>{notice.text}</span>
            </div>
            <button onClick={() => setNotice(null)} aria-label="ปิด"><X size={15} /></button>
          </div>
        )}
        <div className="admin-page-heading"><div><span className="section-eyebrow">BLUEARC BACK OFFICE</span><h1>{activeLabel}</h1><p>{headingDescription(section)}</p></div><div className="admin-heading-actions">{section !== "products" && section !== "game-topup" && <button className="admin-date-btn" onClick={refresh} disabled={loading}><RefreshCw size={14} className={loading ? "ba-spin" : ""} /> รีเฟรชข้อมูล</button>}</div></div>
        {loadError && <div className="ba-error-panel" role="alert"><AlertCircle size={17} /><span>{loadError}</span><button className="admin-date-btn" onClick={refresh}>ลองใหม่</button></div>}
        {loading && <LoadingPanel />}
        {!loading && !loadError && section === "overview" && <Overview summary={summary} />}
        {section === "assistant" && <AiAssistantPanel onStoreMutated={refresh} notify={notify} />}
        {!loading && section === "growth" && <GrowthAndSupportPanel products={adminProducts} />}
        {!loading && !loadError && section === "orders" && <OrdersPanel orders={filteredOrders} query={query} setQuery={setQuery} notify={notify} onUpdated={refresh} />}
        {section === "products" && <ProductManager notify={notify} />}
        {!loading && !loadError && section === "stock" && settings && <StockManagerPanel products={adminProducts} settings={settings} notify={notify} />}
        {!loading && !loadError && section === "wallet" && settings && <FinanceAndCodesPanel settings={settings} topups={filteredTopups} onSettingsSaved={(next) => setSettings(next)} onTopupUpdated={refresh} notify={notify} />}
        {!loading && !loadError && section === "notifications" && <NotificationsPanel notify={notify} />}
        {!loading && !loadError && section === "theme" && settings && <ThemeStudioPanel settings={settings} onSaved={(next) => setSettings(next)} notify={notify} />}
        {!loading && !loadError && section === "members" && <UsersAndDiscountsPanel members={members} onMembersUpdated={setMembers} notify={notify} />}
        {!loading && !loadError && section === "settings" && settings && <SettingsPanel settings={settings} onSaved={(next) => { setSettings(next); notify("บันทึกการตั้งค่าร้านจากระบบแล้ว"); }} onError={(message) => notify(message, true)} />}
        {!loading && !loadError && section === "media" && settings && <MediaStudio settings={settings} onSaved={(next) => setSettings(next)} notify={notify} />}
        {!loading && !loadError && section === "audit" && <AuditPanel entries={filteredAudit} query={query} setQuery={setQuery} />}
        {!loading && !loadError && section === "integrations" && <IntegrationsPanel settings={settings} />}
        {section === "game-topup" && <DisabledPanel icon={<Gamepad2 size={22} />} title="ยังไม่มีผู้ให้บริการเติมเกม" detail="ยังไม่มี API หรือ credentials จากผู้ให้บริการ ระบบจึงไม่เปิดส่งรายการเติมเกมและไม่สร้างสถานะสำเร็จแทน provider" />}
        {!loading && !loadError && section === "mini-games" && settings && <MiniGamesAdminPanel settings={settings} onSaved={(next) => { setSettings(next); notify("บันทึกการตั้งค่ามินิเกมแล้ว"); }} onError={(message) => notify(message, true)} />}
        <footer className="admin-footer"><span>BlueArc Admin · ข้อมูลจากระบบ</span><span>{new Date().getFullYear()}</span></footer>
      </div>
    </main>
  </div>;
}

function headingDescription(section: Section) {
  const descriptions: Record<Section, string> = {
    overview: "ภาพรวมยอดขาย ออเดอร์ และสมาชิกของร้าน", assistant: "ผู้ช่วย AI จัดการสินค้า สต็อก หมวดหมู่ ธีม โค้ด และย้อนเวลาได้ทันที", growth: "ตั้งค่าระดับ VIP, Flash Sale นับถอยหลัง, ชวนเพื่อนรับค่าคอมฯ, เคลมออเดอร์ และรีวิวสินค้า", stock: "เพิ่มหรือนำเข้าสต็อกทีละบรรทัด (เช่น ไอดีxxx รหัส:xxx) สำหรับส่งอัตโนมัติ", notifications: "ตั้งค่า Discord Webhook และดูแจ้งเตือนล่าสุดของร้าน", theme: "ปรับแต่งสี โลโก้ ชื่อร้าน แบนเนอร์ และข้อความบนหน้าร้านได้ทั้งหมด", orders: "ตรวจสอบสถานะและบันทึกหมายเหตุการดำเนินการ", products: "จัดการสินค้าหมวดหมู่ ราคา สต็อก และภาพ", wallet: "ตรวจสอบรายการ TrueMoney และผลที่ยืนยันจากผู้ให้บริการ", members: "จัดการโปรไฟล์ เปลี่ยนชื่อ เปลี่ยนรหัสผ่าน แก้ไขยอดเงิน และตั้งส่วนลดทั้งร้านเฉพาะบุคคล", settings: "ตั้งค่าเบอร์รับ TrueMoney โดยไม่เปิดเผย secret", media: "ครอปและบันทึกภาพผ่านคลัง Supabase Storage", audit: "ประวัติการเปลี่ยนแปลงจาก Admin API", integrations: "สถานะที่ทราบจากค่าตั้งค่าและความสามารถของ API", "game-topup": "สถานะบริการเติมเกม", "mini-games": "สร้างและจัดการมินิเกม พร้อมตั้งค่ารางวัลและอัตราการออกสำหรับแสดงในหมวดหมู่หน้าร้าน",
  };
  return descriptions[section];
}

function Gate({ title, detail, action, busy = false }: { title: string; detail: string; action?: ReactNode; busy?: boolean }) {
  return <main className="ba-gate"><div className="ba-gate-card"><span className="ba-gate-icon">{busy ? <LoaderCircle size={24} className="ba-spin" /> : <ShieldCheck size={24} />}</span><span className="section-eyebrow">BLUEARC ADMIN</span><h1>{title}</h1><p>{detail}</p>{action}</div></main>;
}
function LoadingPanel() {
  return (
    <div className="ba-admin-skeleton-wrap" aria-label="กำลังโหลดข้อมูล">
      <div className="ba-admin-skel-grid">
        {[0, 1, 2, 3].map((idx) => (
          <div className="ba-admin-skel-card" key={idx}>
            <div className="skeleton-box ba-skel-icon" />
            <div className="skeleton-box ba-skel-line w-60" />
            <div className="skeleton-box ba-skel-line w-40" />
          </div>
        ))}
      </div>
      <div className="ba-admin-skel-panel">
        <div className="skeleton-box ba-skel-line w-35" />
        <div className="skeleton-box ba-skel-row" />
        <div className="skeleton-box ba-skel-row" />
        <div className="skeleton-box ba-skel-row" />
      </div>
    </div>
  );
}
function EmptyState({ title, detail }: { title: string; detail?: string }) { return <div className="ba-empty"><Boxes size={21} /><b>{title}</b>{detail && <span>{detail}</span>}</div>; }

function Overview({ summary }: { summary: AdminSummary | null }) {
  if (!summary) return <section className="admin-card"><EmptyState title="ยังไม่มีข้อมูลสรุป" detail="ระบบยังไม่ได้ส่งข้อมูลภาพรวมกลับมา" /></section>;
  const metrics = [
    { icon: <CircleDollarSign size={19} />, label: "ยอดขายรวม", value: money(summary.grossSales), tone: "blue", note: "จากคำสั่งซื้อที่ระบบระบุว่าชำระแล้วหรือกำลังดำเนินการ" },
    { icon: <ShoppingBag size={19} />, label: "คำสั่งซื้อ", value: Number(summary.orders).toLocaleString("th-TH"), tone: "purple", note: `${Number(summary.ordersRecent).toLocaleString("th-TH")} รายการใน 7 วันที่ผ่านมา` },
    { icon: <Wallet size={19} />, label: "เครดิต Wallet", value: money(summary.walletCredits), tone: "mint", note: "ยอดเครดิตสะสมตาม ledger" },
    { icon: <Users size={19} />, label: "สมาชิก", value: Number(summary.members).toLocaleString("th-TH"), tone: "orange", note: "บัญชีในระบบ BlueArc" },
  ];
  const ops = [
    { label: "คำสั่งซื้อกำลังดำเนินการ", value: summary.processingOrders },
    { label: "สินค้าเปิดใช้งาน", value: summary.activeProducts },
    { label: "สินค้าใกล้หมด (≤ 5)", value: summary.lowStock },
  ];
  const hasRecords = summary.orders > 0 || summary.members > 0 || summary.activeProducts > 0 || summary.walletCredits > 0 || summary.grossSales > 0;
  return <>
    <div className="kpi-grid">{metrics.map((metric) => <article className="kpi-card" key={metric.label}><span className={`kpi-icon ${metric.tone}`}>{metric.icon}</span><span className="kpi-label">{metric.label}</span><strong>{metric.value}</strong><span className="ba-kpi-note">{metric.note}</span></article>)}</div>
    <div className="admin-dashboard-grid"><section className="admin-card"><div className="admin-card-heading"><div><h2>สถานะการดำเนินงาน</h2><p>ข้อมูลจาก Admin summary API</p></div><ShieldCheck size={18} className="ba-blue-icon" /></div><div className="ba-summary-list">{ops.map((item) => <div key={item.label}><span>{item.label}</span><b>{Number(item.value).toLocaleString("th-TH")}</b></div>)}</div></section><section className="admin-card"><div className="admin-card-heading"><div><h2>ข้อมูลร้าน</h2><p>ไม่มีการสร้างข้อมูลตัวอย่าง</p></div><LockKeyhole size={17} className="ba-blue-icon" /></div><p className="ba-truth-copy">ตัวเลขทั้งหมดมาจาก API ของระบบ หากฐานข้อมูลยังว่าง ระบบจะแสดงค่าเป็นศูนย์ตามข้อมูลที่ได้รับ</p>{!hasRecords && <EmptyState title="ยังไม่มีรายการในระบบ" detail="เมื่อมีข้อมูลจริง ตัวเลขสรุปจะแสดงที่นี่" />}</section></div>
  </>;
}

function SearchControl({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label className="admin-search"><Search size={15} /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}

function OrdersPanel({ orders, query, setQuery, notify, onUpdated }: { orders: BlueArcOrder[]; query: string; setQuery: (value: string) => void; notify: (message: string, error?: boolean) => void; onUpdated: () => void }) {
  const [drafts, setDrafts] = useState<Record<string, { status: string; note: string }>>({});
  const [busyId, setBusyId] = useState("");
  const onSubmit = async (event: FormEvent, order: BlueArcOrder) => {
    event.preventDefault();
    const draft = drafts[order.id] ?? { status: editableOrderStatus(order.status), note: order.fulfillmentNote ?? "" };
    if (!draft.note.trim()) { notify("กรุณากรอกหมายเหตุการดำเนินการก่อนบันทึก", true); return; }
    setBusyId(order.id);
    try {
      const result = await bluearcApi.admin.updateOrder(order.id, draft.status, draft.note.trim());
      if (result.status === "completed") notify(`อัปเดต ${result.id} เป็นเสร็จสิ้นแล้วตามการยืนยันของผู้ดูแล`);
      else notify(`อัปเดตสถานะคำสั่งซื้อเป็น ${orderStatusLabel[result.status] ?? result.status} แล้ว`);
      onUpdated();
    } catch (cause) { notify(errorMessage(cause), true); }
    finally { setBusyId(""); }
  };
  return <section className="admin-card table-page-card"><div className="table-controls"><SearchControl value={query} onChange={setQuery} placeholder="ค้นหาเลขออเดอร์ สมาชิก หรือสินค้า…" /><span className="ba-count">{orders.length.toLocaleString("th-TH")} รายการ</span></div>
    {orders.length === 0 ? <EmptyState title="ไม่พบคำสั่งซื้อ" detail="รายการที่แสดงมาจาก Admin API เท่านั้น" /> : <div className="admin-table-wrap"><table className="admin-table ba-data-table"><thead><tr><th>เลขคำสั่งซื้อ</th><th>สมาชิก</th><th>สินค้า</th><th>ยอดรวม</th><th>สถานะ</th><th>วันที่</th><th>จัดการสถานะ</th></tr></thead><tbody>{orders.map((order) => {
      const draft = drafts[order.id] ?? { status: editableOrderStatus(order.status), note: order.fulfillmentNote ?? "" };
      const finalized = ["completed", "failed", "cancelled", "refunded"].includes(order.status);
      return <tr key={order.id}><td><b>{order.orderNumber}</b><small>{order.id}</small></td><td>{order.email || order.userId || "—"}</td><td>{order.items.map((item) => `${item.title} × ${item.quantity}`).join(", ") || "—"}</td><td><b>{money(order.total)}</b></td><td><span className={`admin-status ${order.status}`}>{orderStatusLabel[order.status] ?? order.status}</span></td><td>{dateTime(order.createdAt)}</td><td><form className="ba-order-form" onSubmit={(event) => void onSubmit(event, order)}><select aria-label={`สถานะคำสั่งซื้อ ${order.orderNumber}`} value={draft.status} onChange={(event) => setDrafts((current) => ({ ...current, [order.id]: { ...draft, status: event.target.value } }))} disabled={busyId === order.id || finalized}>{["processing", "completed", "failed", "cancelled"].map((status) => <option key={status} value={status}>{orderStatusLabel[status]}</option>)}</select><input aria-label={`หมายเหตุ ${order.orderNumber}`} value={draft.note} onChange={(event) => setDrafts((current) => ({ ...current, [order.id]: { ...draft, note: event.target.value } }))} placeholder="หมายเหตุที่จำเป็น" required maxLength={1000} disabled={busyId === order.id || finalized} /><button className="game-settings-save" type="submit" disabled={busyId === order.id || finalized}>{busyId === order.id ? <LoaderCircle size={14} className="ba-spin" /> : "บันทึก"}</button></form></td></tr>;
    })}</tbody></table></div>}
    <p className="ba-disclaimer"><ShieldCheck size={14} /> การตั้งสถานะ “เสร็จสิ้น” เป็นการยืนยันโดยผู้ดูแลว่าดำเนินการ fulfillment แล้ว ไม่ได้ส่งโค้ดหรือเติมเกมให้อัตโนมัติ</p>
  </section>;
}

function TopupsPanel({ items, query, setQuery, notify, onUpdated }: { items: AdminTopup[]; query: string; setQuery: (value: string) => void; notify: (message: string, error?: boolean) => void; onUpdated: () => void }) {
  return <section className="admin-card table-page-card"><div className="table-controls"><SearchControl value={query} onChange={setQuery} placeholder="ค้นหาอีเมลหรือรหัสรายการ…" /><span className="ba-count">{items.length.toLocaleString("th-TH")} รายการ</span></div>
    {items.length === 0 ? <EmptyState title="ไม่พบรายการเติมเงิน" detail="ยังไม่มีรายการที่ Admin API ส่งกลับมา" /> : <div className="ba-record-list">{items.map((item) => <TopupRow key={item.id} item={item} notify={notify} onUpdated={onUpdated} />)}</div>}
    <p className="ba-disclaimer"><AlertCircle size={14} /> สถานะ processing หรือ unknown ไม่ใช่เครดิต Wallet ห้าม reconcile เป็นสำเร็จจนกว่าจะตรวจประวัติจากผู้ให้บริการ</p>
  </section>;
}

function TopupRow({ item, notify, onUpdated }: { item: AdminTopup; notify: (message: string, error?: boolean) => void; onUpdated: () => void }) {
  const [resolution, setResolution] = useState<"success" | "error">("success");
  const [amount, setAmount] = useState(item.amount == null ? "" : String(item.amount));
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const canReconcile = item.status === "processing" || item.status === "unknown";
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!confirmed) { notify("ยืนยันว่าตรวจประวัติผู้ให้บริการก่อน reconcile", true); return; }
    if (!note.trim()) { notify("กรุณากรอกหมายเหตุการตรวจสอบ", true); return; }
    if (resolution === "success" && (!Number.isFinite(Number(amount)) || Number(amount) <= 0)) { notify("กรอกยอดที่ยืนยันจากประวัติผู้ให้บริการ", true); return; }
    setBusy(true);
    try {
      const result = await bluearcApi.admin.reconcileTopup(item.id, resolution, resolution === "success" ? Number(amount) : null, note.trim());
      if (result.status === "success") notify(`ผู้ให้บริการยืนยันยอด ${money(result.amount)} และระบบบันทึกผลสำเร็จ`);
      else if (result.status === "error") notify("บันทึกผลตรวจสอบเป็นไม่สำเร็จแล้ว");
      else notify(`API ตอบสถานะ ${result.status}; อย่าถือว่าเป็นเครดิตสำเร็จ`, true);
      onUpdated();
    } catch (cause) { notify(errorMessage(cause), true); }
    finally { setBusy(false); }
  };
  return <article className="ba-record-row"><div className="ba-record-head"><span className="history-icon"><Gift size={16} /></span><div className="ba-record-main"><b>{item.email || "ไม่ระบุอีเมล"}</b><small>{item.id}</small></div><span className={`ba-state-chip ${item.status}`}>{topupStatusLabel[item.status] ?? item.status}</span><b>{item.amount == null ? "ยังไม่ยืนยันยอด" : money(item.amount)}</b></div><div className="ba-record-meta"><span>สร้าง {dateTime(item.createdAt)}</span><span>อัปเดต {dateTime(item.updatedAt)}</span></div>{item.message && <p className="ba-provider-message">{item.message}</p>}
    {canReconcile && <form className="ba-reconcile-form" onSubmit={(event) => void submit(event)}><label>ผลที่ตรวจสอบ<select value={resolution} onChange={(event) => setResolution(event.target.value as "success" | "error")} disabled={busy}><option value="success">ผู้ให้บริการยืนยันสำเร็จ</option><option value="error">ผู้ให้บริการยืนยันไม่สำเร็จ</option></select></label>{resolution === "success" && <label>ยอดจากประวัติผู้ให้บริการ (บาท)<input type="number" step="0.01" min="0.01" max="1000000" value={amount} onChange={(event) => setAmount(event.target.value)} required disabled={busy} /></label>}<label className="ba-note-field">หมายเหตุการตรวจสอบ<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder="ระบุแหล่ง/ข้อมูลที่ตรวจสอบ" required disabled={busy} /></label><label className="ba-confirm-check"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={busy} /> ฉันตรวจสอบประวัติรายการกับผู้ให้บริการแล้วและยืนยันผลนี้</label><button className="game-settings-save" disabled={busy || !confirmed}>{busy ? <LoaderCircle size={14} className="ba-spin" /> : <ShieldCheck size={14} />} บันทึกผลตรวจสอบ</button></form>}
  </article>;
}

function MembersPanel({ members, query, setQuery }: { members: AdminMember[]; query: string; setQuery: (value: string) => void }) {
  return <section className="admin-card table-page-card"><div className="table-controls"><SearchControl value={query} onChange={setQuery} placeholder="ค้นหาชื่อ อีเมล หรือรหัสสมาชิก…" /><span className="ba-count">{members.length.toLocaleString("th-TH")} สมาชิก</span></div>{members.length === 0 ? <EmptyState title="ยังไม่มีสมาชิก" detail="ข้อมูลสมาชิกจะแสดงเมื่อ API ส่งรายการจริงกลับมา" /> : <div className="admin-table-wrap"><table className="admin-table ba-data-table"><thead><tr><th>สมาชิก</th><th>รหัสบัญชี</th><th>ยอด Wallet</th><th>วันที่เข้าร่วม</th></tr></thead><tbody>{members.map((member) => <tr key={member.userId}><td><b>{member.displayName || member.email}</b><small>{member.email}</small></td><td>{member.userId}</td><td><b>{money(member.balance)}</b></td><td>{dateTime(member.createdAt)}</td></tr>)}</tbody></table></div>}</section>;
}

function SettingsPanel({ settings, onSaved, onError }: { settings: AdminSettings; onSaved: (settings: AdminSettings) => void; onError: (message: string) => void }) {
  const [phone, setPhone] = useState(settings.truewalletPhone ?? "");
  const initialContact = parseStoreContact(settings.media);
  const [contact, setContact] = useState(initialContact);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPhone(settings.truewalletPhone ?? "");
    setContact(parseStoreContact(settings.media));
  }, [settings]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      onSaved(await bluearcApi.admin.saveSettings({
        truewalletPhone: phone.trim(),
        media: { ...settings.media, __storeContact: contact },
      }));
    }
    catch (cause) { onError(errorMessage(cause)); }
    finally { setBusy(false); }
  };
  return <div className="ba-settings-grid"><section className="admin-card"><div className="admin-card-heading"><div><h2>ตั้งค่าร้านและช่องทางติดต่อ</h2><p>กำหนดเบอร์รับซอง TrueMoney และข้อมูลติดต่อแอดมินที่จะแสดงบนหน้าร้าน</p></div><Gift size={18} className="ba-blue-icon" /></div><form className="ba-settings-form" onSubmit={(event) => void save(event)}><label>เบอร์รับ TrueMoney Gift<input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0XXXXXXXXX หรือ +66XXXXXXXXX" maxLength={16} /></label><label>LINE ID / ลิงก์ LINE<input value={contact.line} onChange={(e) => setContact({ ...contact, line: e.target.value })} placeholder="เช่น @bluearc หรือ https://lin.ee/..." maxLength={160} /></label><label>Discord<input value={contact.discord} onChange={(e) => setContact({ ...contact, discord: e.target.value })} placeholder="เช่น https://discord.gg/..." maxLength={160} /></label><label>Facebook Page<input value={contact.facebook} onChange={(e) => setContact({ ...contact, facebook: e.target.value })} placeholder="เช่น https://facebook.com/..." maxLength={160} /></label><label>อีเมลติดต่อ<input type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} placeholder="support@example.com" maxLength={160} /></label><label>ข้อความเพิ่มเติมสำหรับลูกค้า<input value={contact.note} onChange={(e) => setContact({ ...contact, note: e.target.value })} placeholder="เช่น ตอบแชททุกวัน 09:00–23:00 น." maxLength={240} /></label><button className="game-settings-save" disabled={busy}>{busy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกการตั้งค่าร้าน</button></form></section><section className="admin-card ba-security-card"><LockKeyhole size={20} /><div><h2>ความปลอดภัยของร้านค้า</h2><p>คีย์ลับฝั่งเซิร์ฟเวอร์ถูกเก็บแยกไว้ปลอดภัย ไม่มีการแสดงหรือส่งออกมาที่หน้าเว็บ</p><span className="ba-state-chip success">ป้องกันข้อมูลลับแล้ว</span></div></section></div>;
}

function MiniGamesAdminPanel({ settings, onSaved, onError }: { settings: AdminSettings; onSaved: (settings: AdminSettings) => void; onError: (message: string) => void }) {
  const [config, setConfig] = useState<AdminMiniGamesConfig>(() => parseMiniGamesConfig(settings.media));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setConfig(parseMiniGamesConfig(settings.media));
  }, [settings]);

  const addGame = () => {
    const newGame: AdminMiniGame = {
      id: `game-${Date.now()}`,
      title: "กล่องสุ่มรางวัล BlueArc",
      description: "ลุ้นรับของรางวัลพิเศษจากทางร้าน",
      price: 0,
      badge: "สุ่มรางวัล",
      enabled: true,
      prizes: [
        { id: `p-${Date.now()}-1`, label: "รางวัลใหญ่", chance: 10, rewardNote: "ติดต่อแอดมินเพื่อรับของรางวัล" },
        { id: `p-${Date.now()}-2`, label: "โค้ดส่วนลด 10%", chance: 40, rewardNote: "ใช้ลดราคาสินค้าชิ้นถัดไป" },
        { id: `p-${Date.now()}-3`, label: "ไว้ลุ้นใหม่รอบหน้า", chance: 50, rewardNote: "ขอบคุณที่ร่วมสนุก" },
      ],
    };
    setConfig((prev) => ({ ...prev, games: [...prev.games, newGame] }));
  };

  const updateGame = (gameId: string, patch: Partial<AdminMiniGame>) => {
    setConfig((prev) => ({
      ...prev,
      games: prev.games.map((g) => (g.id === gameId ? { ...g, ...patch } : g)),
    }));
  };

  const removeGame = (gameId: string) => {
    setConfig((prev) => ({ ...prev, games: prev.games.filter((g) => g.id !== gameId) }));
  };

  const addPrize = (gameId: string) => {
    setConfig((prev) => ({
      ...prev,
      games: prev.games.map((g) => g.id === gameId
        ? { ...g, prizes: [...g.prizes, { id: `p-${Date.now()}`, label: "รางวัลใหม่", chance: 10, rewardNote: "" }] }
        : g),
    }));
  };

  const updatePrize = (gameId: string, prizeId: string, patch: { label?: string; chance?: number; rewardNote?: string; imageUrl?: string }) => {
    setConfig((prev) => ({
      ...prev,
      games: prev.games.map((g) => g.id === gameId
        ? { ...g, prizes: g.prizes.map((p) => (p.id === prizeId ? { ...p, ...patch } : p)) }
        : g),
    }));
  };

  const removePrize = (gameId: string, prizeId: string) => {
    setConfig((prev) => ({
      ...prev,
      games: prev.games.map((g) => g.id === gameId
        ? { ...g, prizes: g.prizes.filter((p) => p.id !== prizeId) }
        : g),
    }));
  };

  const saveAll = async () => {
    setBusy(true);
    try {
      const saved = await bluearcApi.admin.saveSettings({
        truewalletPhone: settings.truewalletPhone ?? "",
        media: { ...settings.media, __miniGames: config },
      });
      onSaved(saved);
    } catch (cause) {
      onError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ba-minigame-admin">
      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>ตั้งค่ามินิเกมในหมวดหมู่หน้าร้าน</h2>
            <p>เปิด/ปิดและกำหนดรางวัลด้วยตัวเอง เมื่อเปิดใช้งานจะไปแสดงในหมวดหมู่หน้าร้านทันที</p>
          </div>
          <Gift size={18} className="ba-blue-icon" />
        </div>
        <div className="ba-mg-top-controls">
          <label className="ba-mg-toggle">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
            />
            <span>เปิดแสดงหมวดมินิเกมบนหน้าร้าน</span>
          </label>
          <label className="ba-mg-cat-field">
            <span>ชื่อหมวดหมู่บนหน้าร้าน</span>
            <input
              value={config.categoryName}
              onChange={(e) => setConfig((prev) => ({ ...prev, categoryName: e.target.value }))}
              placeholder="มินิเกม & กล่องสุ่ม"
              maxLength={60}
            />
          </label>
          <div className="ba-mg-actions">
            <button type="button" className="admin-date-btn" onClick={addGame}>
              <Plus size={15} /> เพิ่มมินิเกม
            </button>
            <button type="button" className="game-settings-save" onClick={() => void saveAll()} disabled={busy}>
              {busy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกมินิเกม
            </button>
          </div>
        </div>
      </section>

      {config.games.length === 0 ? (
        <section className="admin-card">
          <EmptyState title="ยังไม่มีมินิเกมที่สร้างไว้" detail="กดปุ่ม 'เพิ่มมินิเกม' ด้านบนเพื่อสร้างกล่องสุ่มหรือวงล้อรางวัลของร้านคุณ" />
        </section>
      ) : (
        <div className="ba-mg-grid">
          {config.games.map((game) => {
            const totalChance = game.prizes.reduce((sum, p) => sum + (Number(p.chance) || 0), 0);
            return (
              <section className="admin-card ba-mg-card" key={game.id}>
                <div className="ba-mg-card-head">
                  <label className="ba-mg-toggle">
                    <input
                      type="checkbox"
                      checked={game.enabled}
                      onChange={(e) => updateGame(game.id, { enabled: e.target.checked })}
                    />
                    <span>เปิดใช้งานเกมนี้</span>
                  </label>
                  <button type="button" className="icon-button" onClick={() => removeGame(game.id)} aria-label="ลบมินิเกม">
                    <Trash2 size={15} />
                  </button>
                </div>

                <div className="ba-mg-fields">
                  <label>
                    ชื่อมินิเกม
                    <input value={game.title} onChange={(e) => updateGame(game.id, { title: e.target.value })} maxLength={100} />
                  </label>
                  <label>
                    ป้ายกำกับ (Badge)
                    <input value={game.badge} onChange={(e) => updateGame(game.id, { badge: e.target.value })} maxLength={30} />
                  </label>
                  <label>
                    ราคาต่อรอบ (บาท, 0 = เล่นฟรี)
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={game.price}
                      onChange={(e) => updateGame(game.id, { price: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </label>
                  <label className="ba-mg-full">
                    คำอธิบายสั้นๆ
                    <input value={game.description} onChange={(e) => updateGame(game.id, { description: e.target.value })} maxLength={200} />
                  </label>
                </div>

                <div className="ba-mg-prizes-head">
                  <b>รายการรางวัล ({game.prizes.length}) · โอกาสรวม {totalChance}%</b>
                  <button type="button" className="admin-date-btn" onClick={() => addPrize(game.id)}>
                    <Plus size={14} /> เพิ่มรางวัล
                  </button>
                </div>

                <div className="ba-mg-prize-cols" aria-hidden="true">
                  <span>ชื่อรางวัล</span>
                  <span>โอกาสออก (%)</span>
                  <span>รูปภาพรางวัล (1:1)</span>
                  <span>ข้อความหลังสุ่มได้</span>
                  <span />
                </div>

                <div className="ba-mg-prize-list">
                  {game.prizes.map((prize) => (
                    <div className="ba-mg-prize-row ba-mg-prize-row-img" key={prize.id}>
                      <input
                        value={prize.label}
                        onChange={(e) => updatePrize(game.id, prize.id, { label: e.target.value })}
                        placeholder="เช่น บัตรทรู 50 บาท หรือ เกลือ"
                        maxLength={100}
                      />
                      <div className="ba-suffix-input ba-percent-box">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="1"
                          value={prize.chance}
                          onChange={(e) => updatePrize(game.id, prize.id, { chance: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                          placeholder="0"
                          title="โอกาสออก (%)"
                        />
                        <span>%</span>
                      </div>
                      <ImageUploadInput
                        compact
                        value={prize.imageUrl || ""}
                        onChange={(val) => updatePrize(game.id, prize.id, { imageUrl: val })}
                        placeholder="ลิงก์หรืออัปโหลดภาพ"
                        maxWidth={500}
                      />
                      <input
                        value={prize.rewardNote}
                        onChange={(e) => updatePrize(game.id, prize.id, { rewardNote: e.target.value })}
                        placeholder="รายละเอียดรางวัล / วิธีรับ"
                        maxLength={140}
                      />
                      <button type="button" className="icon-button" onClick={() => removePrize(game.id, prize.id)} aria-label="ลบรางวัล">
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

const mediaPresets: { key: ImageCropperPreset; label: string; ratio: string; where: string }[] = [
  { key: "logo", label: "โลโก้ร้าน", ratio: "1:1 (512×512 px)", where: "แสดงที่มุมซ้ายบนของแถบเมนูร้าน และหน้าเข้าสู่ระบบ" },
  { key: "hero_slider", label: "ภาพสไลด์หน้าแรก", ratio: "4:1 (2000×500 px)", where: "แบนเนอร์ใหญ่ด้านบนสุดของหน้าแรกหน้าร้าน" },
  { key: "desktop_background", label: "พื้นหลังหลัก (คอมพิวเตอร์)", ratio: "16:9 (1920×1080 px)", where: "ภาพพื้นหลังหน้าเว็บเมื่อเปิดบนหน้าจอคอมพิวเตอร์" },
  { key: "tablet_background", label: "พื้นหลังหลัก (แท็บเล็ต)", ratio: "3:4 (1024×1366 px)", where: "ภาพพื้นหลังหน้าเว็บเมื่อเปิดบน iPad / Tablet" },
  { key: "mobile_background", label: "พื้นหลังหลัก (มือถือ)", ratio: "9:16 (1080×1920 px)", where: "ภาพพื้นหลังหน้าเว็บเมื่อเปิดบนโทรศัพท์มือถือ" },
  { key: "side_announcement", label: "ประกาศด้านข้าง", ratio: "1:2 (500×1000 px)", where: "แบนเนอร์แนวตั้งสำหรับประกาศโปรโมชันด้านข้าง" },
  { key: "help_button", label: "ปุ่มช่วยเหลือ / ติดต่อแอดมิน", ratio: "2:1 (1000×500 px)", where: "ภาพปุ่มช่วยเหลือและช่องทางติดต่อผู้ดูแล" },
  { key: "category_banner", label: "แบนเนอร์หมวดหมู่สินค้า", ratio: "164:45 (1640×450 px)", where: "แบนเนอร์หัวข้อด้านบนเมื่อลูกค้ากดเลือกหมวดหมู่" },
];

function MediaStudio({ settings, onSaved, notify }: { settings: AdminSettings; onSaved: (next: AdminSettings) => void; notify: (message: string, error?: boolean) => void }) {
  const [preset, setPreset] = useState<ImageCropperPreset>("logo");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const activeSlot = mediaPresets.find((p) => p.key === preset) || mediaPresets[0];

  const handleCrop = async (result: ImageCropperResult) => {
    setBusy(true);
    try {
      const uploaded = await bluearcApi.admin.uploadAsset({ slot: preset, preset, dataUrl: result.dataUrl, dimensions: { width: result.width, height: result.height }, crop: result.crop });
      const saved = await bluearcApi.admin.saveSettings({ media: { ...settings.media, [preset]: uploaded.asset.url } });
      onSaved(saved);
      setFile(null);
      notify(`บันทึกภาพ "${activeSlot.label}" เรียบร้อยแล้ว`);
    } catch (cause) {
      notify(errorMessage(cause), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-card ba-media-studio">
      <div className="admin-card-heading">
        <div>
          <h2>คลังภาพประจำตำแหน่งบนเว็บ</h2>
          <p>กดเลือกตำแหน่งที่ต้องการเปลี่ยนภาพ ด้านล่างจะบอกชัดเจนว่าภาพนั้นไปแสดงตรงไหนของหน้าร้าน</p>
        </div>
        <Boxes size={18} className="ba-blue-icon" />
      </div>

      <div className="ba-media-slot-grid">
        {mediaPresets.map((item) => {
          const url = typeof settings.media[item.key] === "string" ? (settings.media[item.key] as string) : "";
          const isSelected = preset === item.key;
          return (
            <button
              key={item.key}
              type="button"
              className={isSelected ? "ba-media-slot-card is-selected" : "ba-media-slot-card"}
              onClick={() => setPreset(item.key)}
            >
              <div className="ba-media-slot-thumb">
                {url ? <img src={url} alt={item.label} /> : <span>ยังไม่มีภาพ</span>}
              </div>
              <div className="ba-media-slot-info">
                <strong>{item.label}</strong>
                <em className="ba-ratio-badge">{item.ratio}</em>
                <small>{item.where}</small>
              </div>
            </button>
          );
        })}
      </div>

      <div className="ba-media-active-bar">
        <div>
          <strong>ตำแหน่งที่เลือก: {activeSlot.label}</strong>
          <small>{activeSlot.where} · ขนาดแนะนำ {activeSlot.ratio}</small>
        </div>
        <label className="image-upload-button">
          <span>เลือกรูปภาพเพื่อครอป & บันทึก</span>
          <input type="file" accept="image/*" onChange={(event) => { setFile(event.target.files?.[0] ?? null); event.target.value = ""; }} />
        </label>
      </div>

      {file && <ImageCropper file={file} preset={preset} onCancel={() => setFile(null)} onSave={(result) => void handleCrop(result)} />}
      {busy && <div className="ba-inline-busy"><LoaderCircle size={15} className="ba-spin" /> กำลังอัปโหลดและบันทึก…</div>}
    </section>
  );
}

function AuditPanel({ entries, query, setQuery }: { entries: AdminAuditEntry[]; query: string; setQuery: (value: string) => void }) {
  return <section className="admin-card table-page-card"><div className="table-controls"><SearchControl value={query} onChange={setQuery} placeholder="ค้นหาผู้ทำรายการ การกระทำ หรือประเภท…" /><span className="ba-count">{entries.length.toLocaleString("th-TH")} รายการ</span></div>{entries.length === 0 ? <EmptyState title="ยังไม่มีประวัติผู้ดูแล" detail="แสดงเฉพาะรายการจาก audit API" /> : <div className="audit-list">{entries.map((entry) => <article className="audit-row ba-audit-row" key={entry.id}><span className="user-avatar">{(entry.actorEmail || "A").slice(0, 1).toUpperCase()}</span><span><b>{entry.actorEmail || "ไม่ระบุผู้ทำรายการ"}</b><small>{entry.action} · {entry.entityType}{entry.entityId ? ` · ${entry.entityId}` : ""}</small></span><time>{dateTime(entry.createdAt)}</time></article>)}</div>}</section>;
}
function IntegrationsPanel({ settings }: { settings: AdminSettings | null }) {
  const phoneConfigured = Boolean(settings?.truewalletPhone);
  return <div className="integration-settings-grid"><section className="admin-card integration-setting-card"><span className="integration-setting-icon"><Gift size={19} /></span><div><h2>TrueMoney Gift</h2><p>เบอร์รับซอง: {phoneConfigured ? settings?.truewalletPhone : "ยังไม่ได้ตั้งค่า"}</p><p>API key: อยู่ protected server-side และไม่ถูกเปิดเผยใน browser; API ไม่มี endpoint รายงานสถานะ provider</p><span className="integration-off"><i /> สถานะ provider ยังตรวจสอบจากหน้านี้ไม่ได้</span></div></section><section className="admin-card integration-setting-card"><span className="integration-setting-icon"><Gamepad2 size={19} /></span><div><h2>Game top-up provider</h2><p>ยังไม่มี provider API/credentials สำหรับส่งคำสั่งเติมเกม</p><span className="integration-off"><i /> ปิดการทำรายการ</span></div></section><section className="admin-card integration-setting-card"><span className="integration-setting-icon"><CircleDollarSign size={19} /></span><div><h2>PromptPay / ชำระสินค้า</h2><p>ยังไม่มีข้อกำหนดและ provider ที่ตรวจสอบได้</p><span className="integration-off"><i /> ปิดไว้</span></div></section><section className="admin-card integration-setting-card"><span className="integration-setting-icon"><ShieldCheck size={19} /></span><div><h2>BlueArc Admin API</h2><p>การโหลดหน้านี้และข้อมูลผู้ดูแลผ่าน API ที่ตรวจสิทธิ์จากเซิร์ฟเวอร์</p><span className="ba-state-chip success">การยืนยันตัวตนผ่านแล้ว</span></div></section></div>;
}
function DisabledPanel({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return <section className="admin-card ba-disabled-panel"><span className="ba-disabled-icon">{icon}</span><div><span className="section-eyebrow">ปิดการทำรายการ</span><h2>{title}</h2><p>{detail}</p></div></section>;
}
