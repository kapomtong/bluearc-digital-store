import { useEffect, useMemo, useState } from "react";
import {
  Award,
  Check,
  Clock,
  Crown,
  Flame,
  Gift,
  MessageSquareWarning,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import {
  bluearcApi,
  type BlueArcProduct,
  type FlashSaleConfig,
  type ReferralConfig,
  type ReviewRecord,
  type SupportTicketRecord,
  type VipTierItem,
  type VipTiersConfig,
} from "@/lib/bluearc-api";

type GrowthSubTab = "vip" | "flash" | "referral" | "tickets" | "reviews";

const FLASH_COLOR_PRESETS = ["#f97316", "#ef4444", "#ec4899", "#8b5cf6", "#0ea5e9", "#10b981"];
const VIP_EMBLEM_PRESETS = [
  { label: "Bronze", src: "/ranks/rank-bronze.png" },
  { label: "Silver", src: "/ranks/rank-silver.png" },
  { label: "Gold", src: "/ranks/rank-gold.png" },
  { label: "Diamond", src: "/ranks/rank-diamond.png" },
  { label: "Master", src: "/ranks/rank-master.png" },
  { label: "Crimson", src: "/ranks/rank-crimson.png" },
  { label: "Emerald", src: "/ranks/rank-emerald.png" },
  { label: "Mythic", src: "/ranks/rank-mythic.png" },
  { label: "Celestial", src: "/ranks/rank-celestial.png" },
];
const VIP_ICON_PRESETS = ["👑", "⚡", "🔥", "🌟"];

function RankEmblem({ icon, size = 28 }: { icon: string; size?: number }) {
  if (icon.startsWith("/") || icon.startsWith("http")) {
    return <img src={icon} alt="" style={{ width: size, height: size, objectFit: "contain", display: "block" }} />;
  }
  return <span style={{ fontSize: Math.max(14, size * 0.72), lineHeight: 1 }}>{icon || "⭐"}</span>;
}

function toLocalDatetimeValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function GrowthAndSupportPanel({ products }: { products: BlueArcProduct[] }) {
  const [subTab, setSubTab] = useState<GrowthSubTab>("vip");
  const cachedGrowth = (() => {
    try {
      const raw = window.localStorage.getItem("bluearc.growth.cache.v1");
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  })();
  const [loading, setLoading] = useState(() => !cachedGrowth);
  const [saving, setSaving] = useState(false);

  const [vip, setVip] = useState<VipTiersConfig>(() => cachedGrowth?.vipTiers ?? { enabled: false, tiers: [] });
  const [flash, setFlash] = useState<FlashSaleConfig>(() => cachedGrowth?.flashSale ?? {
    enabled: false,
    title: "⚡ FLASH SALE ดีลเดือดจำกัดเวลา",
    endsAt: null,
    accentColor: "#f97316",
    items: [],
  });
  const [referral, setReferral] = useState<ReferralConfig>(() => cachedGrowth?.referral ?? {
    enabled: false,
    commissionPercent: 5,
    welcomeBonus: 10,
    note: "ชวนเพื่อนสมัครและกรอกโค้ด รับค่าคอมฯ เข้ากระเป๋าทุกออเดอร์",
  });
  const [refStats, setRefStats] = useState<Record<string, { count: number; totalEarned: number }>>(() => cachedGrowth?.referralStats ?? {});
  const [tickets, setTickets] = useState<SupportTicketRecord[]>(() => cachedGrowth?.tickets ?? []);
  const [reviews, setReviews] = useState<ReviewRecord[]>(() => cachedGrowth?.reviews ?? []);

  const [ticketFilter, setTicketFilter] = useState<"all" | SupportTicketRecord["status"]>("all");
  const [ticketDrafts, setTicketDrafts] = useState<Record<string, { status: SupportTicketRecord["status"]; adminReply: string; replacementCode: string }>>({});
  const [nowTick, setNowTick] = useState(() => Date.now());

  const loadData = async () => {
    if (!cachedGrowth) setLoading(true);
    try {
      const data = await bluearcApi.admin.growth();
      setVip(data.vipTiers);
      setFlash(data.flashSale);
      setReferral(data.referral);
      setRefStats(data.referralStats || {});
      setTickets(data.tickets || []);
      setReviews(data.reviews || []);
      try { window.localStorage.setItem("bluearc.growth.cache.v1", JSON.stringify(data)); } catch { /* ignore */ }
      const drafts: Record<string, { status: SupportTicketRecord["status"]; adminReply: string; replacementCode: string }> = {};
      for (const t of data.tickets || []) {
        drafts[t.id] = {
          status: t.status,
          adminReply: t.adminReply || "",
          replacementCode: t.replacementCode || "",
        };
      }
      setTicketDrafts(drafts);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "โหลดข้อมูลโปรโมชัน & เคลมไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const flashCountdown = useMemo(() => {
    if (!flash.endsAt) return { h: "00", m: "00", s: "00", expired: false };
    const diff = new Date(flash.endsAt).getTime() - nowTick;
    if (Number.isNaN(diff) || diff <= 0) return { h: "00", m: "00", s: "00", expired: true };
    const totalSec = Math.floor(diff / 1000);
    const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
    const s = String(totalSec % 60).padStart(2, "0");
    return { h, m, s, expired: false };
  }, [flash.endsAt, nowTick]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const openTicketsCount = useMemo(
    () => tickets.filter((t) => t.status === "open" || t.status === "investigating").length,
    [tickets]
  );

  const totalInvited = useMemo(
    () => Object.values(refStats).reduce((sum, s) => sum + (s.count || 0), 0),
    [refStats]
  );
  const totalCommission = useMemo(
    () => Object.values(refStats).reduce((sum, s) => sum + (s.totalEarned || 0), 0),
    [refStats]
  );

  const handleSaveVip = async () => {
    setSaving(true);
    try {
      const res = await bluearcApi.admin.saveVipTiers(vip);
      setVip(res.vipTiers);
      toast.success("บันทึกระบบระดับสมาชิก VIP เรียบร้อยแล้ว");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "บันทึก VIP ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveFlash = async () => {
    setSaving(true);
    try {
      const res = await bluearcApi.admin.saveFlashSale(flash);
      setFlash(res.flashSale);
      toast.success("บันทึก Flash Sale เรียบร้อยแล้ว");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "บันทึก Flash Sale ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReferral = async () => {
    setSaving(true);
    try {
      const res = await bluearcApi.admin.saveReferral(referral);
      setReferral(res.referral);
      toast.success("บันทึกระบบชวนเพื่อนรับค่าคอมฯ เรียบร้อยแล้ว");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "บันทึก Referral ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateTicket = async (ticketId: string) => {
    const draft = ticketDrafts[ticketId];
    if (!draft) return;
    setSaving(true);
    try {
      const res = await bluearcApi.admin.updateTicket(ticketId, draft);
      setTickets(res.tickets);
      toast.success("อัปเดตสถานะและคำตอบเคลมแล้ว");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "อัปเดตเคสไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      const res = await bluearcApi.admin.deleteReview(reviewId);
      setReviews(res.reviews);
      toast.success("ลบรีวิวเรียบร้อยแล้ว");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ลบรีวิวไม่สำเร็จ");
    }
  };

  const addVipTier = () => {
    const idx = vip.tiers.length + 1;
    const next: VipTierItem = {
      id: `tier-${Date.now().toString(36)}`,
      name: `VIP Tier ${idx}`,
      minSpend: idx * 500,
      discountPercent: Math.min(25, idx * 3),
      freeSpinsBonus: idx,
      badgeColor: "#0ea5e9",
      icon: "/ranks/rank-silver.png",
      perksNote: "สิทธิพิเศษสำหรับลูกค้าระดับนี้",
    };
    setVip((prev) => ({ ...prev, tiers: [...prev.tiers, next] }));
  };

  const updateTier = (id: string, patch: Partial<VipTierItem>) => {
    setVip((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const removeTier = (id: string) => {
    setVip((prev) => ({ ...prev, tiers: prev.tiers.filter((t) => t.id !== id) }));
  };

  const toggleFlashProduct = (productId: string) => {
    setFlash((prev) => {
      const exists = prev.items.some((x) => x.productId === productId);
      if (exists) {
        return { ...prev, items: prev.items.filter((x) => x.productId !== productId) };
      }
      return { ...prev, items: [...prev.items, { productId, discountPercent: 15 }] };
    });
  };

  const setFlashProductDiscount = (productId: string, discountPercent: number) => {
    const pct = Math.max(1, Math.min(90, discountPercent || 1));
    setFlash((prev) => ({
      ...prev,
      items: prev.items.map((x) => (x.productId === productId ? { ...x, discountPercent: pct } : x)),
    }));
  };

  const setQuickFlashDuration = (hours: number) => {
    const target = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    setFlash((prev) => ({ ...prev, endsAt: target }));
  };

  const filteredTickets = useMemo(() => {
    if (ticketFilter === "all") return tickets;
    return tickets.filter((t) => t.status === ticketFilter);
  }, [tickets, ticketFilter]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return "0.0";
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation interactive pills */}
      <div className="ba-growth-subnav">
        <button type="button" className={`ba-growth-pill ${subTab === "vip" ? "is-active" : ""}`} onClick={() => setSubTab("vip")}>
          <Crown size={15} />
          <span>ระดับ VIP อัตโนมัติ</span>
          <span className={`ba-pill-dot ${vip.enabled ? "is-on" : ""}`} />
        </button>
        <button type="button" className={`ba-growth-pill ${subTab === "flash" ? "is-active" : ""}`} onClick={() => setSubTab("flash")}>
          <Zap size={15} />
          <span>Flash Sale นับถอยหลัง</span>
          <span className={`ba-pill-dot ${flash.enabled ? "is-on" : ""}`} />
        </button>
        <button type="button" className={`ba-growth-pill ${subTab === "referral" ? "is-active" : ""}`} onClick={() => setSubTab("referral")}>
          <Users size={15} />
          <span>ชวนเพื่อนรับค่าคอมฯ</span>
          <span className={`ba-pill-dot ${referral.enabled ? "is-on" : ""}`} />
        </button>
        <button type="button" className={`ba-growth-pill ${subTab === "tickets" ? "is-active" : ""}`} onClick={() => setSubTab("tickets")}>
          <MessageSquareWarning size={15} />
          <span>แจ้งเคลม / ปัญหา</span>
          {openTicketsCount > 0 ? <span className="ba-pill-count">{openTicketsCount}</span> : null}
        </button>
        <button type="button" className={`ba-growth-pill ${subTab === "reviews" ? "is-active" : ""}`} onClick={() => setSubTab("reviews")}>
          <Star size={15} />
          <span>รีวิว &amp; ดาว ({reviews.length})</span>
        </button>
        <button type="button" className="ba-growth-refresh" onClick={() => void loadData()} title="รีเฟรชข้อมูล">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {loading ? (
        <div className="ba-admin-skeleton-wrap">
          <div className="ba-admin-skel-grid">
            {[0, 1].map((i) => (
              <div className="ba-admin-skel-card" key={i}>
                <div className="skeleton-box ba-skel-line w-60" />
                <div className="skeleton-box ba-skel-row" />
                <div className="skeleton-box ba-skel-line w-40" />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* 1. VIP TIERS */}
      {!loading && subTab === "vip" ? (
        <section className="ba-panel-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Crown size={20} className="text-amber-500" />
                ระบบระดับสมาชิก VIP อัตโนมัติ
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เลื่อนยศอัตโนมัติจากยอดซื้อสะสมของลูกค้า พร้อมส่วนลดทั้งร้านและแถมสิทธิ์หมุนมินิเกม
              </p>
            </div>
            <label className="ba-neon-switch">
              <input
                type="checkbox"
                checked={vip.enabled}
                onChange={(e) => setVip((p) => ({ ...p, enabled: e.target.checked }))}
              />
              <span className="ba-neon-switch-track" />
              <span className="text-xs font-bold">{vip.enabled ? "เปิดใช้งานแล้ว" : "ปิดอยู่"}</span>
            </label>
          </div>

          {/* Live VIP Preview Strip */}
          <div className="ba-vip-preview-strip">
            {vip.tiers.map((tier) => (
              <div
                key={tier.id}
                className="ba-vip-preview-badge"
                style={{ ["--vip-color" as string]: tier.badgeColor }}
              >
                <span className="ba-vip-preview-icon"><RankEmblem icon={tier.icon} size={32} /></span>
                <div>
                  <div className="text-xs font-extrabold">{tier.name}</div>
                  <div className="text-[11px] opacity-80">
                    ยอด {tier.minSpend.toLocaleString()}฿ · ลด {tier.discountPercent}% · +{tier.freeSpinsBonus} สปิน
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {vip.tiers.map((tier, idx) => (
              <div key={tier.id} className="ba-tier-editor-card" style={{ borderColor: `${tier.badgeColor}55` }}>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <RankEmblem icon={tier.icon} size={28} />
                    <span className="text-xs font-bold text-slate-400">ยศลำดับที่ {idx + 1}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTier(tier.id)}
                    className="text-rose-500 hover:bg-rose-50 p-1.5 rounded-lg transition"
                    title="ลบระดับนี้"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <label className="col-span-2">
                    <span className="font-semibold text-slate-600">ชื่อระดับ VIP</span>
                    <input
                      className="ba-input mt-1"
                      value={tier.name}
                      onChange={(e) => updateTier(tier.id, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    <span className="font-semibold text-slate-600">ยอดซื้อสะสมขั้นต่ำ (฿)</span>
                    <input
                      type="number"
                      min={0}
                      className="ba-input mt-1"
                      value={tier.minSpend}
                      onChange={(e) => updateTier(tier.id, { minSpend: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span className="font-semibold text-slate-600">ส่วนลดทั้งร้าน (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      className="ba-input mt-1"
                      value={tier.discountPercent}
                      onChange={(e) => updateTier(tier.id, { discountPercent: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span className="font-semibold text-slate-600">โบนัสฟรีสปิน</span>
                    <input
                      type="number"
                      min={0}
                      className="ba-input mt-1"
                      value={tier.freeSpinsBonus}
                      onChange={(e) => updateTier(tier.id, { freeSpinsBonus: Number(e.target.value) })}
                    />
                  </label>
                  <label>
                    <span className="font-semibold text-slate-600">สีป้ายยศ</span>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="color"
                        value={tier.badgeColor}
                        onChange={(e) => updateTier(tier.id, { badgeColor: e.target.value })}
                        className="h-9 w-11 rounded-lg border border-slate-200 cursor-pointer"
                      />
                      <input
                        className="ba-input flex-1"
                        value={tier.badgeColor}
                        onChange={(e) => updateTier(tier.id, { badgeColor: e.target.value })}
                      />
                    </div>
                  </label>
                  <div className="col-span-2">
                    <span className="font-semibold text-slate-600 block mb-1.5">ไอคอนประจำยศ (เลือกตราแรงค์ 3D หรือใส่ลิงก์/อีโมจิ)</span>
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      {VIP_EMBLEM_PRESETS.map((em) => (
                        <button
                          key={em.src}
                          type="button"
                          onClick={() => updateTier(tier.id, { icon: em.src })}
                          title={em.label}
                          className={`p-1.5 rounded-xl border transition ${
                            tier.icon === em.src ? "border-sky-500 bg-sky-50 scale-110 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <img src={em.src} alt={em.label} className="w-7 h-7 object-contain" />
                        </button>
                      ))}
                      {VIP_ICON_PRESETS.map((ic) => (
                        <button
                          key={ic}
                          type="button"
                          onClick={() => updateTier(tier.id, { icon: ic })}
                          className={`px-2 py-1.5 rounded-xl border text-sm transition ${
                            tier.icon === ic ? "border-sky-500 bg-sky-50 scale-110" : "border-slate-200 bg-white"
                          }`}
                        >
                          {ic}
                        </button>
                      ))}
                    </div>
                    <input
                      className="ba-input"
                      placeholder="/ranks/rank-silver.png หรือ URL รูปภาพ"
                      value={tier.icon}
                      onChange={(e) => updateTier(tier.id, { icon: e.target.value })}
                    />
                  </div>
                  <label className="col-span-2">
                    <span className="font-semibold text-slate-600">คำอธิบายสิทธิพิเศษ</span>
                    <input
                      className="ba-input mt-1"
                      value={tier.perksNote}
                      onChange={(e) => updateTier(tier.id, { perksNote: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="button" onClick={addVipTier} className="ba-btn-secondary">
              <Plus size={15} /> เพิ่มระดับ VIP ใหม่
            </button>
            <button type="button" disabled={saving} onClick={() => void handleSaveVip()} className="ba-btn-primary">
              <Check size={15} /> {saving ? "กำลังบันทึก..." : "บันทึกการตั้งค่า VIP"}
            </button>
          </div>
        </section>
      ) : null}

      {/* 2. FLASH SALE */}
      {!loading && subTab === "flash" ? (
        <section className="ba-panel-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Flame size={20} className="text-orange-500" />
                Flash Sale นับถอยหลังหน้าร้าน
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                แสดงแบนเนอร์นับถอยหลังแบบเรียลไทม์พร้อมลดราคา/คืนเงินอัตโนมัติเมื่อลูกค้าสั่งซื้อ
              </p>
            </div>
            <label className="ba-neon-switch">
              <input
                type="checkbox"
                checked={flash.enabled}
                onChange={(e) => setFlash((p) => ({ ...p, enabled: e.target.checked }))}
              />
              <span className="ba-neon-switch-track" />
              <span className="text-xs font-bold">{flash.enabled ? "เปิดใช้งานแล้ว" : "ปิดอยู่"}</span>
            </label>
          </div>

          {/* Live Countdown Preview */}
          <div
            className="ba-flash-banner"
            style={{ ["--flash-accent" as string]: flash.accentColor }}
          >
            <div className="ba-flash-left">
              <span className="ba-flash-chip">
                <Zap size={13} /> LIVE PREVIEW
              </span>
              <div className="text-base font-extrabold">{flash.title || "⚡ FLASH SALE"}</div>
              <div className="text-xs opacity-85">ร่วมรายการ {flash.items.length} สินค้า</div>
            </div>
            <div className="ba-flash-timer">
              <div className="ba-flash-box"><span>{flashCountdown.h}</span><small>ชม.</small></div>
              <b>:</b>
              <div className="ba-flash-box"><span>{flashCountdown.m}</span><small>นาที</small></div>
              <b>:</b>
              <div className="ba-flash-box"><span>{flashCountdown.s}</span><small>วิ</small></div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <label>
              <span className="font-semibold text-slate-600">หัวข้อ Flash Sale</span>
              <input
                className="ba-input mt-1"
                value={flash.title}
                onChange={(e) => setFlash((p) => ({ ...p, title: e.target.value }))}
              />
            </label>
            <label>
              <span className="font-semibold text-slate-600">เวลาสิ้นสุดโปรโมชัน</span>
              <input
                type="datetime-local"
                className="ba-input mt-1"
                value={toLocalDatetimeValue(flash.endsAt)}
                onChange={(e) => {
                  const val = e.target.value;
                  setFlash((p) => ({ ...p, endsAt: val ? new Date(val).toISOString() : null }));
                }}
              />
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {[1, 3, 6, 12, 24].map((hr) => (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => setQuickFlashDuration(hr)}
                    className="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-orange-300 font-semibold"
                  >
                    +{hr} ชม.
                  </button>
                ))}
              </div>
            </label>
            <div className="md:col-span-2">
              <span className="font-semibold text-slate-600 block mb-1.5">สีไฮไลต์ Flash Sale</span>
              <div className="flex flex-wrap items-center gap-2">
                {FLASH_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setFlash((p) => ({ ...p, accentColor: c }))}
                    className={`w-8 h-8 rounded-full border-2 transition ${flash.accentColor === c ? "scale-110 ring-2 ring-offset-2 ring-slate-400" : "border-white"}`}
                    style={{ background: c }}
                  />
                ))}
                <input
                  type="color"
                  value={flash.accentColor}
                  onChange={(e) => setFlash((p) => ({ ...p, accentColor: e.target.value }))}
                  className="h-8 w-12 rounded cursor-pointer border border-slate-200"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-600 mb-2">
              เลือกสินค้าที่เข้าร่วม Flash Sale ({flash.items.length} รายการ)
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-80 overflow-y-auto pr-1">
              {products.map((prod) => {
                const picked = flash.items.find((x) => x.productId === prod.id);
                const finalPrice = picked
                  ? Math.max(0, Math.round(prod.price * (1 - picked.discountPercent / 100)))
                  : prod.price;
                return (
                  <div
                    key={prod.id}
                    className={`p-2.5 rounded-xl border transition ${
                      picked ? "border-orange-400 bg-orange-50/70 shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={Boolean(picked)}
                          onChange={() => toggleFlashProduct(prod.id)}
                          className="mt-1 accent-orange-500"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{prod.title}</div>
                          <div className="text-[11px] text-slate-500">
                            ปกติ ฿{prod.price.toLocaleString()}
                            {picked ? <span className="text-orange-600 font-bold"> → เหลือ ฿{finalPrice.toLocaleString()}</span> : null}
                          </div>
                        </div>
                      </label>
                    </div>
                    {picked ? (
                      <div className="mt-2 flex items-center gap-2 text-[11px]">
                        <span className="font-semibold text-orange-700">ลด %:</span>
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={picked.discountPercent}
                          onChange={(e) => setFlashProductDiscount(prod.id, Number(e.target.value))}
                          className="w-16 px-2 py-1 rounded border border-orange-300 bg-white font-bold text-center"
                        />
                        <span className="text-orange-600 font-bold">-{picked.discountPercent}%</span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="button" disabled={saving} onClick={() => void handleSaveFlash()} className="ba-btn-primary">
              <Check size={15} /> {saving ? "กำลังบันทึก..." : "บันทึก Flash Sale"}
            </button>
          </div>
        </section>
      ) : null}

      {/* 3. REFERRAL */}
      {!loading && subTab === "referral" ? (
        <section className="ba-panel-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Gift size={20} className="text-emerald-500" />
                ระบบชวนเพื่อนรับค่าคอมมิชชัน (Affiliate)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                สมาชิกทุกคนจะมีรหัสแนะนำเพื่อนส่วนตัว เมื่อเพื่อนซื้อสินค้า ผู้แนะนำได้ % เข้ากระเป๋าอัตโนมัติ
              </p>
            </div>
            <label className="ba-neon-switch">
              <input
                type="checkbox"
                checked={referral.enabled}
                onChange={(e) => setReferral((p) => ({ ...p, enabled: e.target.checked }))}
              />
              <span className="ba-neon-switch-track" />
              <span className="text-xs font-bold">{referral.enabled ? "เปิดใช้งานแล้ว" : "ปิดอยู่"}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200">
              <div className="text-xs font-semibold text-emerald-700">เพื่อนที่สมัครผ่านโค้ดรวม</div>
              <div className="text-2xl font-black text-emerald-900 mt-1">{totalInvited.toLocaleString()} คน</div>
            </div>
            <div className="p-4 rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-200">
              <div className="text-xs font-semibold text-sky-700">ค่าคอมฯ ที่จ่ายออกไปแล้วรวม</div>
              <div className="text-2xl font-black text-sky-900 mt-1">฿{totalCommission.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <label>
              <span className="font-semibold text-slate-600">ค่าคอมมิชชันที่ผู้แนะนำได้รับต่อออเดอร์ (%)</span>
              <input
                type="number"
                min={0}
                max={50}
                className="ba-input mt-1"
                value={referral.commissionPercent}
                onChange={(e) => setReferral((p) => ({ ...p, commissionPercent: Number(e.target.value) }))}
              />
            </label>
            <label>
              <span className="font-semibold text-slate-600">โบนัสต้อนรับเพื่อนใหม่เมื่อกรอกโค้ด (฿)</span>
              <input
                type="number"
                min={0}
                max={500}
                className="ba-input mt-1"
                value={referral.welcomeBonus}
                onChange={(e) => setReferral((p) => ({ ...p, welcomeBonus: Number(e.target.value) }))}
              />
            </label>
            <label className="md:col-span-2">
              <span className="font-semibold text-slate-600">ข้อความเชิญชวนที่แสดงในหน้าบัญชีลูกค้า</span>
              <input
                className="ba-input mt-1"
                value={referral.note}
                onChange={(e) => setReferral((p) => ({ ...p, note: e.target.value }))}
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button type="button" disabled={saving} onClick={() => void handleSaveReferral()} className="ba-btn-primary">
              <Check size={15} /> {saving ? "กำลังบันทึก..." : "บันทึกระบบชวนเพื่อน"}
            </button>
          </div>
        </section>
      ) : null}

      {/* 4. SUPPORT TICKETS */}
      {!loading && subTab === "tickets" ? (
        <section className="ba-panel-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <ShieldCheck size={20} className="text-sky-500" />
                ศูนย์รับแจ้งเคลม &amp; ปัญหาออเดอร์ ({tickets.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ตอบกลับลูกค้า เปลี่ยนสถานะ และแนบโค้ดชดเชยส่งตรงเข้าหน้ารายการสั่งซื้อของลูกค้าได้ทันที
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {(["all", "open", "investigating", "resolved", "rejected"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTicketFilter(st)}
                  className={`px-3 py-1.5 rounded-full font-bold border transition ${
                    ticketFilter === st ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  {st === "all" ? "ทั้งหมด" : st === "open" ? "รอตรวจ" : st === "investigating" ? "กำลังตรวจ" : st === "resolved" ? "เคลมสำเร็จ" : "ปฏิเสธ"}
                </button>
              ))}
            </div>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-400">ยังไม่มีรายการแจ้งเคลมในหมวดนี้</div>
          ) : (
            <div className="space-y-3">
              {filteredTickets.map((t) => {
                const draft = ticketDrafts[t.id] || {
                  status: t.status,
                  adminReply: t.adminReply || "",
                  replacementCode: t.replacementCode || "",
                };
                return (
                  <div key={t.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-slate-900 text-white">
                          #{t.orderNumber}
                        </span>
                        <span className="font-bold text-sm">{t.subject}</span>
                      </div>
                      <span className={`ba-ticket-status is-${t.status}`}>
                        {t.status === "open" ? "รอตรวจสอบ" : t.status === "investigating" ? "กำลังตรวจสอบ" : t.status === "resolved" ? "เคลมสำเร็จ" : "ปฏิเสธ"}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      ผู้แจ้ง: <b className="text-slate-700">{t.email}</b> · <Clock size={11} className="inline" /> {new Date(t.createdAt).toLocaleString("th-TH")}
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap">
                      {t.message}
                    </div>

                    <div className="grid gap-2.5 md:grid-cols-3 text-xs">
                      <label>
                        <span className="font-semibold text-slate-600">อัปเดตสถานะ</span>
                        <select
                          className="ba-input mt-1"
                          value={draft.status}
                          onChange={(e) =>
                            setTicketDrafts((prev) => ({
                              ...prev,
                              [t.id]: { ...draft, status: e.target.value as SupportTicketRecord["status"] },
                            }))
                          }
                        >
                          <option value="open">รอตรวจสอบ</option>
                          <option value="investigating">กำลังตรวจสอบ</option>
                          <option value="resolved">เคลมสำเร็จ</option>
                          <option value="rejected">ปฏิเสธเคส</option>
                        </select>
                      </label>
                      <label>
                        <span className="font-semibold text-slate-600">โค้ดชดเชยใหม่ (ถ้ามี)</span>
                        <input
                          className="ba-input mt-1 font-mono"
                          placeholder="ใส่โค้ดหรือไอดีใหม่ให้ลูกค้า"
                          value={draft.replacementCode}
                          onChange={(e) =>
                            setTicketDrafts((prev) => ({
                              ...prev,
                              [t.id]: { ...draft, replacementCode: e.target.value },
                            }))
                          }
                        />
                      </label>
                      <label className="md:col-span-3">
                        <span className="font-semibold text-slate-600">ข้อความตอบกลับถึงลูกค้า</span>
                        <textarea
                          rows={2}
                          className="ba-input mt-1"
                          placeholder="แจ้งผลการตรวจสอบหรือคำแนะนำ..."
                          value={draft.adminReply}
                          onChange={(e) =>
                            setTicketDrafts((prev) => ({
                              ...prev,
                              [t.id]: { ...draft, adminReply: e.target.value },
                            }))
                          }
                        />
                      </label>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleUpdateTicket(t.id)}
                        className="ba-btn-primary text-xs"
                      >
                        <Send size={13} /> บันทึก &amp; ส่งคำตอบเคลม
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* 5. REVIEWS */}
      {!loading && subTab === "reviews" ? (
        <section className="ba-panel-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold flex items-center gap-2">
                <Award size={20} className="text-amber-500" />
                จัดการรีวิว &amp; คะแนนดาวสินค้า
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                คะแนนเฉลี่ยทั้งร้าน: <b className="text-amber-600">★ {avgRating}</b> จาก {reviews.length} รีวิว
              </p>
            </div>
          </div>

          {reviews.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-400">ยังไม่มีรีวิวจากลูกค้า</div>
          ) : (
            <div className="space-y-2.5">
              {reviews.map((rv) => {
                const prod = productMap.get(rv.productId);
                return (
                  <div key={rv.id} className="p-3.5 rounded-2xl border border-slate-200 bg-white flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-amber-500 font-bold text-xs">
                          {"★".repeat(rv.rating)}{"☆".repeat(Math.max(0, 5 - rv.rating))}
                        </span>
                        <span className="text-xs font-extrabold text-slate-800">{rv.buyerName}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 truncate max-w-[240px]">
                          {prod?.title || rv.productId}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700">{rv.comment}</p>
                      <div className="text-[10px] text-slate-400">{new Date(rv.createdAt).toLocaleString("th-TH")}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteReview(rv.id)}
                      className="text-rose-500 hover:bg-rose-50 p-2 rounded-xl transition shrink-0"
                      title="ลบรีวิวนี้"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
