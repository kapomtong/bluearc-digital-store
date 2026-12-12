import { useState } from "react";
import { Link } from "wouter";
import {
  Activity, ArrowDownToLine, ArrowLeft, ArrowUpRight, Bell, Boxes, Check, ChevronDown,
  CircleDollarSign, Clock3, Gamepad2, Gift, LayoutDashboard, LifeBuoy, ListFilter,
  LockKeyhole, MoreHorizontal, Package, Search, Settings2, ShieldCheck, ShoppingBag,
  ShoppingCart, Users, Wallet, X,
} from "lucide-react";
import { ProductManager } from "@/components/admin/ProductManager";
import { MiniGameSettingsPanel } from "@/components/admin/MiniGameSettingsPanel";
import { loadDemoStore, saveDemoStore, type DemoStoreState } from "@/lib/demo-store";

type Section = "overview" | "orders" | "products" | "wallet" | "game-topup" | "mini-games" | "members" | "integrations" | "audit";
const nav: { id: Section; label: string; icon: typeof LayoutDashboard; count?: string }[] = [
  { id: "overview", label: "ภาพรวม", icon: LayoutDashboard },
  { id: "orders", label: "คำสั่งซื้อ", icon: ShoppingCart, count: "8" },
  { id: "products", label: "สินค้าและสต็อก", icon: Package },
  { id: "wallet", label: "Wallet / เติมเงิน", icon: Wallet, count: "3" },
  { id: "game-topup", label: "เติมเกม", icon: Gamepad2 },
  { id: "mini-games", label: "มินิเกม", icon: Gift },
  { id: "members", label: "สมาชิก", icon: Users },
  { id: "integrations", label: "การเชื่อมต่อ", icon: Settings2 },
  { id: "audit", label: "ประวัติผู้ดูแล", icon: Activity },
];
const orderRows = [
  ["BA-261212-0042", "natcha.p", "Mobile Legends Diamonds", "฿49.00", "กำลังจัดส่ง", "processing"],
  ["BA-261212-0041", "wut_88", "Steam Wallet Code", "฿100.00", "รอตรวจสอบ", "pending"],
  ["BA-261212-0040", "mild_s", "Free Fire Diamonds", "฿35.00", "สำเร็จ (DEMO)", "done"],
  ["BA-261212-0039", "tony.g", "Roblox Digital Credit", "฿149.00", "สำเร็จ (DEMO)", "done"],
];

function AdminBrand() {
  return <span className="admin-brand"><span className="brand-symbol"><span /></span><span>Blue<span>Arc</span></span></span>;
}
function DemoTag() { return <span className="admin-demo-tag"><i /> DEMO MODE</span>; }

export default function Admin() {
  const [section, setSection] = useState<Section>("overview");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [store, setStore] = useState(loadDemoStore);
  const activeLabel = nav.find((item) => item.id === section)?.label ?? "ภาพรวม";
  const notify = (message: string) => setNotice(message);
  const updateStore = (next: DemoStoreState) => {
    setStore(next);
    try {
      saveDemoStore(next);
    } catch {
      notify("เบราว์เซอร์จัดเก็บข้อมูลไม่สำเร็จ — พื้นที่ localStorage อาจเต็ม");
    }
  };

  return <div className="admin-app">
    <aside className={`admin-sidebar ${mobileNav ? "admin-sidebar-open" : ""}`}>
      <div className="admin-sidebar-brand"><Link href="/" className="admin-brand-link"><AdminBrand /></Link><button className="admin-close-nav" onClick={() => setMobileNav(false)}><X size={18} /></button></div>
      <div className="store-switcher"><span className="store-switcher-icon">BA</span><span><b>BlueArc Store</b><small>bluearc.demo</small></span><ChevronDown size={14} /></div>
      <span className="sidebar-section-label">เมนูหลัก</span>
      <nav className="admin-nav">{nav.map(({ id, label, icon: Icon, count }) => <button key={id} className={section === id ? "admin-nav-item active" : "admin-nav-item"} onClick={() => { setSection(id); setMobileNav(false); setNotice(""); }}><Icon size={17} /><span>{label}</span>{count && <span className="nav-count">{count}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><button className="admin-nav-item" onClick={() => notify("ศูนย์ช่วยเหลือเป็นตัวอย่าง") }><LifeBuoy size={17} /><span>ศูนย์ช่วยเหลือ</span></button><div className="admin-user-card"><span className="user-avatar">P</span><span><b>คุณ Poom</b><small>ผู้ดูแลร้าน · DEMO</small></span><MoreHorizontal size={17} /></div></div>
    </aside>
    {mobileNav && <button className="admin-nav-scrim" aria-label="ปิดเมนู" onClick={() => setMobileNav(false)} />}
    <main className="admin-main">
      <header className="admin-topbar"><div className="admin-top-left"><button className="admin-mobile-menu" onClick={() => setMobileNav(true)}><span className="sr-only">เมนู</span><LayoutDashboard size={19} /></button><span className="admin-breadcrumb">หลังบ้าน <span>/</span> {activeLabel}</span><DemoTag /></div><div className="admin-top-right"><button className="admin-icon-action" onClick={() => notify("ไม่มีการแจ้งเตือนใหม่ใน DEMO")} aria-label="การแจ้งเตือน"><Bell size={18} /><i /></button><span className="top-divider" /><span className="admin-top-avatar">P</span><span className="admin-top-user">Poom <ChevronDown size={14} /></span></div></header>
      <div className="admin-content">
        {notice && <div className="admin-toast"><Check size={16} />{notice}<button onClick={() => setNotice("")} aria-label="ปิด"><X size={15} /></button></div>}
        <div className="admin-page-heading"><div><span className="section-eyebrow">BLUEARC BACK OFFICE</span><h1>{activeLabel}</h1><p>{section === "overview" ? "สรุปภาพรวมร้านค้าและรายการล่าสุด" : `จัดการ${activeLabel}ในระบบตัวอย่าง`}</p></div><div className="admin-heading-actions"><button className="admin-date-btn" onClick={() => notify("กำลังแสดงข้อมูล 7 วันที่ผ่านมา (DEMO)")}><Clock3 size={15} /> 7 วันที่ผ่านมา <ChevronDown size={14} /></button><button className="admin-export-btn" onClick={() => notify("การส่งออกถูกปิดในโหมด DEMO")}><ArrowDownToLine size={15} /> ส่งออก</button></div></div>

        {section === "overview" && <>
          <div className="admin-demo-banner"><span className="demo-banner-icon"><ShieldCheck size={17} /></span><span><b>ข้อมูลตัวอย่างสำหรับสาธิต</b><small>ตัวเลขและสถานะทั้งหมดเป็น DEMO ไม่มีการชำระเงินจริงหรือเชื่อมต่อ API</small></span><button onClick={() => notify("ข้อมูลนี้ไม่ได้มาจากธุรกรรมจริง")}>เรียนรู้เพิ่มเติม <ArrowUpRight size={14} /></button></div>
          <div className="kpi-grid"><Kpi icon={<CircleDollarSign size={19} />} label="ยอดขายรวม" value="฿24,580" change="+12.8%" tone="blue" note="เทียบช่วงก่อนหน้า · DEMO" /><Kpi icon={<ShoppingBag size={19} />} label="คำสั่งซื้อ" value="184" change="+8.4%" tone="purple" note="รายการตัวอย่าง" /><Kpi icon={<Wallet size={19} />} label="ยอดเติม Wallet" value="฿8,250" change="3 รอตรวจ" tone="mint" note="ตัวอย่างเท่านั้น" /><Kpi icon={<Users size={19} />} label="สมาชิกทั้งหมด" value="1,284" change="+28" tone="orange" note="บัญชีจำลอง" /></div>
          <div className="admin-dashboard-grid"><section className="admin-card sales-card"><div className="admin-card-heading"><div><h2>ภาพรวมยอดขาย</h2><p>แนวโน้ม 7 วันล่าสุด · ข้อมูล DEMO</p></div><button className="dots-button" onClick={() => notify("ตัวเลือกกราฟ (DEMO)")}><MoreHorizontal size={18} /></button></div><div className="sales-summary"><strong>฿24,580</strong><span className="positive-change">↑ 12.8%</span></div><div className="chart-area"><div className="chart-y-labels"><span>8k</span><span>6k</span><span>4k</span><span>2k</span><span>0</span></div><div className="chart-grid"><i /><i /><i /><i /><div className="bar-set">{[42, 58, 46, 74, 54, 88, 67].map((height, index) => <div className="bar-column" key={index}><span style={{ height: `${height}%` }} /><small>{["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."][index]}</small></div>)}</div></div></div></section>
            <section className="admin-card quick-card"><div className="admin-card-heading"><div><h2>งานที่ต้องดูแล</h2><p>รายการที่ต้องดำเนินการต่อ</p></div><span className="attention-dot" /></div><button className="task-row" onClick={() => setSection("orders")}><span className="task-icon task-yellow"><ShoppingCart size={17} /></span><span><b>ออเดอร์รอจัดส่ง</b><small>มี 8 รายการรอดำเนินการ</small></span><strong>08</strong><ArrowUpRight size={15} /></button><button className="task-row" onClick={() => setSection("wallet")}><span className="task-icon task-purple"><Wallet size={17} /></span><span><b>คำขอเติมเงิน</b><small>ตัวอย่าง 3 รายการรอตรวจ</small></span><strong>03</strong><ArrowUpRight size={15} /></button><button className="task-row" onClick={() => setSection("products")}><span className="task-icon task-red"><Boxes size={17} /></span><span><b>สินค้าใกล้หมด</b><small>2 สินค้าสต็อกต่ำ (DEMO)</small></span><strong>02</strong><ArrowUpRight size={15} /></button><button className="task-row" onClick={() => setSection("game-topup")}><span className="task-icon task-blue"><Gamepad2 size={17} /></span><span><b>งานเติมเกมค้าง</b><small>API ยังไม่เชื่อมต่อ</small></span><strong>—</strong><ArrowUpRight size={15} /></button></section></div>
          <section className="admin-card recent-orders-card"><div className="admin-card-heading"><div><h2>คำสั่งซื้อล่าสุด</h2><p>ติดตามรายการล่าสุดในร้าน</p></div><button className="admin-view-all" onClick={() => setSection("orders")}>ดูทั้งหมด <ArrowUpRight size={14} /></button></div><OrderTable rows={orderRows.slice(0, 3)} notify={notify} /></section>
          <div className="admin-lower-grid"><section className="admin-card stock-card"><div className="admin-card-heading"><div><h2>สินค้าใกล้หมด</h2><p>รายการตัวอย่างในคลังสินค้า</p></div><button className="dots-button" onClick={() => setSection("products")}><ArrowUpRight size={16} /></button></div>{[["Steam Wallet Code", "8 ชิ้น", 22], ["Free Fire Diamonds", "12 ชิ้น", 45], ["Mobile Legends Diamonds", "36 ชิ้น", 78]].map(([name, stock, value]) => <div className="stock-row" key={name as string}><span><b>{name}</b><small>คงเหลือ {stock}</small></span><div className="stock-bar"><i style={{ width: `${value}%` }} /></div></div>)}</section><section className="admin-card integration-card"><div className="admin-card-heading"><div><h2>สถานะการเชื่อมต่อ</h2><p>ช่องทางและ API ที่ตั้งค่าไว้</p></div><button className="dots-button" onClick={() => setSection("integrations")}><ArrowUpRight size={16} /></button></div><div className="integration-row"><span className="integration-mark tm-mark">T</span><span><b>TrueMoney Gift</b><small>ยังไม่เชื่อมต่อ</small></span><span className="integration-state">ปิด</span></div><div className="integration-row"><span className="integration-mark game-mark"><Gamepad2 size={16} /></span><span><b>Game top-up API</b><small>รอข้อมูลจากผู้ให้บริการ</small></span><span className="integration-state">ปิด</span></div><div className="integration-foot"><LockKeyhole size={14} /> Secret จะเก็บฝั่งเซิร์ฟเวอร์เท่านั้น</div></section></div>
        </>}

        {section === "orders" && <section className="admin-card table-page-card"><div className="table-controls"><label className="admin-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาเลขออเดอร์หรือสมาชิก..." /></label><button className="admin-date-btn" onClick={() => notify("ตัวกรองสถานะ (DEMO)")}><ListFilter size={15} /> สถานะทั้งหมด <ChevronDown size={14} /></button></div><OrderTable rows={orderRows.filter((row) => row.join(" ").toLowerCase().includes(query.toLowerCase()))} notify={notify} /></section>}
	        {section === "products" && <>
          <div className="admin-local-demo-note"><ShieldCheck size={16} /><span><b>ข้อมูล DEMO ในเบราว์เซอร์นี้เท่านั้น</b> การแก้ไขสินค้าและสต๊อกจะบันทึกใน localStorage ของอุปกรณ์นี้ ยังไม่ซิงก์ Supabase หรืออุปกรณ์อื่น</span></div>
          <ProductManager store={store} onChange={updateStore} notify={notify} />
        </>}
        {section === "wallet" && <div className="admin-two-col"><section className="admin-card"><div className="admin-card-heading"><div><h2>คำขอเติมเงิน</h2><p>ตรวจสอบและจัดการสถานะตัวอย่าง</p></div><span className="pending-count">3 รายการ</span></div><div className="topup-admin-list">{[["TP-240612-018", "natcha.p", "TrueMoney Gift · DEMO", "฿300.00"], ["TP-240612-016", "wut_88", "TrueMoney Gift · DEMO", "฿150.00"], ["TP-240611-104", "mild_s", "ตัวอย่าง", "฿500.00"]].map(([id, user, channel, amount]) => <div className="topup-admin-item" key={id}><span className="history-icon"><Gift size={16} /></span><span><b>{id} · {user}</b><small>{channel}</small></span><strong>{amount}</strong><span className="status-chip status-processing"><span />รอตรวจ</span><button className="outline-button tiny" onClick={() => notify("การอนุมัติถูกปิดใน DEMO — Wallet ไม่เปลี่ยน")}>ตรวจสอบ</button></div>)}</div></section><section className="admin-card"><div className="admin-card-heading"><div><h2>สรุป Wallet (DEMO)</h2><p>ตัวเลขตัวอย่างเท่านั้น</p></div></div><div className="wallet-admin-number">฿8,250</div><p className="muted-copy">ยอดเติมเงินจำลองใน 7 วันที่ผ่านมา</p><div className="wallet-mini-stat"><span>รายการปรับยอด</span><b>0 · DEMO</b></div><div className="wallet-mini-stat"><span>การคืนเงิน</span><b>฿0.00</b></div><button className="admin-export-btn full-width" onClick={() => notify("Ledger จะเชื่อม Supabase หลังตั้งค่า RLS")}>ดู Ledger DEMO <ArrowUpRight size={14} /></button></section></div>}
        {section === "game-topup" && <section className="admin-card integration-detail-card"><div className="integration-detail-icon"><Gamepad2 size={23} /></div><div><h2>Game top-up API</h2><p>ระบบจะยังไม่ส่งคำสั่งเติมจนกว่าจะได้รับเอกสาร API และกำหนดค่าอย่างปลอดภัย</p><div className="integration-checks"><span><i /> ยังไม่มี API key</span><span><i /> ยังไม่มีแพ็กเกจจากผู้ให้บริการ</span><span><i /> โหมดตัวอย่างเท่านั้น</span></div><button className="admin-export-btn" onClick={() => notify("เชื่อม API ภายหลังเมื่อได้รับเอกสารจากเจ้าของร้าน")}>ดูคู่มือการเชื่อมต่อ <ArrowUpRight size={14} /></button></div><DemoTag /></section>}
	        {section === "mini-games" && <>
          <div className="admin-local-demo-note"><ShieldCheck size={16} /><span><b>การตั้งค่า DEMO ในเบราว์เซอร์นี้เท่านั้น</b> เปอร์เซ็นต์มีผลกับเกมที่เปิดบนอุปกรณ์นี้เท่านั้น ยังไม่ซิงก์ Supabase และไม่ใช่ผลสุ่มฝั่งเซิร์ฟเวอร์</span></div>
          <MiniGameSettingsPanel settings={store.miniGameSettings} onSave={(miniGameSettings) => updateStore({ ...store, miniGameSettings })} notify={notify} />
        </>}
        {section === "members" && <section className="admin-card table-page-card"><div className="table-controls"><label className="admin-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาสมาชิก..." /></label><button className="admin-date-btn" onClick={() => notify("ตัวกรองสมาชิก (DEMO)")}><ListFilter size={15} /> ตัวกรอง</button></div><div className="member-list">{[["P", "poom43025", "สมาชิก", "฿1,250", "12 ธ.ค. 2026"], ["N", "natcha.p", "สมาชิก", "฿460", "12 ธ.ค. 2026"], ["W", "wut_88", "ตัวแทน", "฿2,180", "11 ธ.ค. 2026"], ["M", "mild_s", "สมาชิก", "฿850", "10 ธ.ค. 2026"]].filter((row) => row.join(" ").toLowerCase().includes(query.toLowerCase())).map(([initial, user, role, balance, date]) => <div className="member-row" key={user}><span className="user-avatar">{initial}</span><span><b>{user}</b><small>เข้าร่วม {date}</small></span><span className="member-role">{role}</span><strong>{balance}</strong><button className="dots-button" onClick={() => notify("จัดการสมาชิกเป็น DEMO — ไม่มีการเปลี่ยนยอดจริง")}><MoreHorizontal size={18} /></button></div>)}</div></section>}
        {section === "integrations" && <div className="integration-settings-grid"><IntegrationCard name="TrueMoney Gift / อั่งเปา" desc="รอเอกสาร API จากเจ้าของร้าน · ยังไม่มีการรับเงินจริง" icon={<Gift size={20} />} notify={notify} /><IntegrationCard name="Game top-up provider" desc="ยังไม่เชื่อมต่อ · ไม่มีการส่งคำสั่งเติมเกม" icon={<Gamepad2 size={20} />} notify={notify} /><IntegrationCard name="Supabase" desc="โปรเจกต์ active · เตรียม schema BlueArc แล้ว แต่ยังปิด runtime/API access" icon={<Boxes size={20} />} notify={notify} /><IntegrationCard name="ช่องทางธนาคาร / PromptPay" desc="ปิดไว้จนกว่าจะมีข้อกำหนดและ credentials" icon={<CircleDollarSign size={20} />} notify={notify} /></div>}
        {section === "audit" && <section className="admin-card table-page-card"><div className="admin-card-heading"><div><h2>ประวัติการทำงานตัวอย่าง</h2><p>รายการจำลองสำหรับแสดงรูปแบบ audit log</p></div><button className="admin-date-btn" onClick={() => notify("ตัวกรองช่วงเวลา (DEMO)")}><Clock3 size={15} /> 7 วัน <ChevronDown size={14} /></button></div><div className="audit-list">{[["P", "คุณ Poom", "เปิดดูรายการเติมเงิน", "Wallet / เติมเงิน", "วันนี้ 14:32"], ["S", "Staff demo", "ดูรายละเอียดคำสั่งซื้อ", "คำสั่งซื้อ", "วันนี้ 13:58"], ["P", "คุณ Poom", "เปิดหน้า Integration", "การเชื่อมต่อ", "วันนี้ 12:44"], ["S", "Staff demo", "ดูสต็อกสินค้า", "สินค้าและสต็อก", "11 ธ.ค. 2026"]].map(([initial, user, action, target, time]) => <div className="audit-row" key={`${user}-${time}`}><span className="user-avatar">{initial}</span><span><b>{user}</b><small>{action}</small></span><span className="audit-target">{target}</span><time>{time}</time><DemoTag /></div>)}</div></section>}

        <footer className="admin-footer"><span>BlueArc Admin · DEMO</span><span>ข้อมูลตัวอย่างเท่านั้น · {new Date().getFullYear()}</span></footer>
      </div>
    </main>
  </div>;
}

function Kpi({ icon, label, value, change, tone, note }: { icon: React.ReactNode; label: string; value: string; change: string; tone: string; note: string }) {
  return <article className="kpi-card"><span className={`kpi-icon ${tone}`}>{icon}</span><span className="kpi-label">{label}</span><strong>{value}</strong><span className="kpi-meta"><b>{change}</b><small>{note}</small></span><span className="kpi-sparkline"><i /><i /><i /><i /><i /><i /><i /></span></article>;
}
function OrderTable({ rows, notify }: { rows: string[][]; notify: (message: string) => void }) {
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>เลขคำสั่งซื้อ</th><th>สมาชิก</th><th>สินค้า</th><th>ยอดรวม</th><th>สถานะ</th><th /></tr></thead><tbody>{rows.map(([id, user, item, amount, status, state]) => <tr key={id}><td><b>{id}</b><small>DEMO</small></td><td>{user}</td><td>{item}</td><td><b>{amount}</b></td><td><span className={`admin-status ${state}`}><i />{status}</span></td><td><button className="dots-button" onClick={() => notify(`ดู ${id} เป็นข้อมูลตัวอย่าง`)}><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table></div>;
}
function IntegrationCard({ name, desc, icon, notify }: { name: string; desc: string; icon: React.ReactNode; notify: (message: string) => void }) {
  return <section className="admin-card integration-setting-card"><div className="integration-setting-icon">{icon}</div><div><h2>{name}</h2><p>{desc}</p><span className="integration-off"><i /> ยังไม่เชื่อมต่อ</span></div><button className="admin-export-btn" onClick={() => notify(`${name}: ตั้งค่าไว้ภายหลังเมื่อมีเอกสารและ credentials`)}>ตั้งค่า <ArrowUpRight size={14} /></button></section>;
}
