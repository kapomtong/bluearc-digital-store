import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  Bell,
  Check,
  Coins,
  Copy,
  Gift,
  LoaderCircle,
  Palette,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trash2,
  Upload,
  KeyRound,
  Menu,
  Percent,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import {
  bluearcApi,
  type AdminMember,
  type EmailVerifyPerk,
  type AdminNotificationItem,
  type AdminSettings,
  type AdminTopup,
  type BlueArcProduct,
  type CodeRedemptionRecord,
  type NotificationConfig,
  type PromoCodeRecord,
  type PromoCodeType,
} from "@/lib/bluearc-api";
import {
  defaultStoreMenus,
  defaultQuickTiles,
  defaultThemeConfig,
  parseMiniGamesConfig,
  parseStoreMenus,
  parseStoreTheme,
  type StoreMenuItemConfig,
  type StoreThemeConfig,
} from "@/lib/store-config";
import { ImageUploadInput } from "@/components/admin/ImageUploadInput";

const money = (value: number | null | undefined) =>
  `฿${Number(value ?? 0).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const dateTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
};

const errMsg = (cause: unknown) => (cause instanceof Error ? cause.message : "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง");

type SelectOption = { value: string; label: string; group?: string; badge?: string; hint?: string };

function CustomSelect({ value, onChange, options, title }: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  title?: string;
  searchable?: boolean;
}) {
  return <select aria-label={title} value={value} onChange={(event) => onChange(event.target.value)}>
    {options.map((option) => <option key={option.value} value={option.value}>
      {option.group ? `${option.group}: ` : ""}{option.label}{option.badge ? ` (${option.badge})` : ""}
    </option>)}
  </select>;
}

export function StockManagerPanel({
  products,
  settings,
  notify,
}: {
  products: BlueArcProduct[];
  settings: AdminSettings;
  notify: (msg: string, error?: boolean) => void;
}) {
  const miniGames = parseMiniGamesConfig(settings.media);
  const prizeTargets = miniGames.games.flatMap((g) =>
    g.prizes.map((p) => ({
      key: `prize:${p.id}`,
      label: `[รางวัลมินิเกม] ${g.title} → ${p.label}`,
    })),
  );
  const allTargets = [
    ...products.map((p) => ({ key: p.id, label: `[สินค้า] ${p.title}` })),
    ...prizeTargets,
  ];

  const [pools, setPools] = useState<Record<string, string[]>>({});
  const [targetKey, setTargetKey] = useState(() => allTargets[0]?.key ?? "");
  const [linesText, setLinesText] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadPools = async () => {
    setLoading(true);
    try {
      const res = await bluearcApi.admin.stock();
      setPools(res.pools || {});
      const firstKey = targetKey || allTargets[0]?.key || "";
      if (firstKey) {
        setTargetKey(firstKey);
        setLinesText((res.pools?.[firstKey] || []).join("\n"));
      }
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPools();
  }, []);

  const handleSelectTarget = (nextKey: string) => {
    setTargetKey(nextKey);
    setLinesText((pools[nextKey] || []).join("\n"));
  };

  const handleFileImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const text = await file.text();
    const incoming = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (incoming.length === 0) {
      notify("ไม่พบข้อมูลในไฟล์ที่นำเข้า", true);
      return;
    }
    const existing = linesText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    setLinesText([...existing, ...incoming].join("\n"));
    notify(`นำเข้า ${incoming.length} บรรทัดแล้ว (อย่าลืมกดบันทึกสต็อก)`);
  };

  const handleSave = async () => {
    if (!targetKey) {
      notify("กรุณาเลือกสินค้าหรือรางวัลก่อน", true);
      return;
    }
    const lines = linesText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    setBusy(true);
    try {
      const res = await bluearcApi.admin.saveStock(targetKey, lines);
      setPools(res.pools || {});
      notify(`บันทึกสต็อก ${lines.length} รายการเรียบร้อยแล้ว`);
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setBusy(false);
    }
  };

  const [stockMode, setStockMode] = useState<"cards" | "bulk">("cards");
  const [quickStockItem, setQuickStockItem] = useState("");
  const [stockFilter, setStockFilter] = useState("");

  const currentLines = linesText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const addSingleStock = () => {
    const val = quickStockItem.trim();
    if (!val) return;
    setLinesText((prev) => (prev.trim() ? `${prev.trim()}\n${val}` : val));
    setQuickStockItem("");
  };

  const removeStockAt = (index: number) => {
    const next = currentLines.filter((_, i) => i !== index);
    setLinesText(next.join("\n"));
  };

  return (
    <div className="ba-extra-stack">
      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>จัดการสต็อกอัตโนมัติ (พิมพ์ทีละบรรทัดหรือนำเข้าไฟล์)</h2>
            <p>ใส่ข้อมูลสินค้า เช่น ไอดีxxx รหัส:xxx หรือ เกลือ บรรทัดละ 1 ชิ้น ระบบจะตัดส่งให้อัตโนมัติทันทีเมื่อมีคนซื้อหรือสุ่มได้</p>
          </div>
          <button type="button" className="admin-date-btn" onClick={() => void loadPools()} disabled={loading}>
            <RefreshCw size={14} className={loading ? "ba-spin" : ""} /> รีเฟรช
          </button>
        </div>

        {allTargets.length === 0 ? (
          <p className="ba-help-copy">ยังไม่มีสินค้าหรือรางวัลมินิเกม กรุณาสร้างสินค้าหรือมินิเกมก่อน</p>
        ) : (
          <div className="ba-stock-editor">
            <div className="ba-stock-controls">
              <div className="ba-stock-select-label">
                <span>เลือกสินค้าหรือรางวัลมินิเกม</span>
                <CustomSelect
                  title="เลือกสินค้าหรือรางวัลที่ต้องการเติมสต็อก"
                  searchable
                  value={targetKey}
                  onChange={(val) => handleSelectTarget(val)}
                  options={[
                    ...products.map((p) => ({
                      value: p.id,
                      label: p.title,
                      group: "สินค้าในร้าน",
                      badge: `${(pools[p.id] || []).length} ชิ้น`,
                    })),
                    ...prizeTargets.map((pt) => ({
                      value: pt.key,
                      label: pt.label.replace(/^\[รางวัลมินิเกม\]\s*/, ""),
                      group: "รางวัลมินิเกม",
                      badge: `${(pools[pt.key] || []).length} ชิ้น`,
                    })),
                  ]}
                />
              </div>

              <label className="image-upload-button ba-import-btn">
                <Upload size={15} />
                <span>นำเข้าไฟล์ .txt / .csv</span>
                <input type="file" accept=".txt,.csv,text/plain" onChange={(e) => void handleFileImport(e)} />
              </label>
            </div>

            <div className="ba-stock-mode-bar">
              <div className="ba-stock-meta">
                <span>รายการสต็อกทั้งหมด</span>
                <b className="ba-stock-count-pill">พร้อมส่ง {currentLines.length} ชิ้น</b>
              </div>
              <div className="ba-stock-mode-tabs">
                <button type="button" className={stockMode === "cards" ? "is-active" : ""} onClick={() => setStockMode("cards")}>
                  มุมมองรายการ
                </button>
                <button type="button" className={stockMode === "bulk" ? "is-active" : ""} onClick={() => setStockMode("bulk")}>
                  วางหลายบรรทัด
                </button>
              </div>
            </div>

            {stockMode === "cards" ? (
              <div className="ba-stock-cards-panel">
                <div className="ba-stock-quick-add">
                  <input
                    value={quickStockItem}
                    onChange={(e) => setQuickStockItem(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSingleStock(); } }}
                    placeholder="พิมพ์ 1 รายการ เช่น ไอดีxxx รหัส:xxx หรือ เกลือ แล้วกด Enter"
                  />
                  <button type="button" className="admin-date-btn" onClick={addSingleStock}>
                    <Plus size={14} /> เพิ่มรายการ
                  </button>
                </div>

                {currentLines.length > 4 && (
                  <input
                    className="ba-stock-search-input"
                    value={stockFilter}
                    onChange={(e) => setStockFilter(e.target.value)}
                    placeholder="ค้นหาในรายการสต็อก..."
                  />
                )}

                {currentLines.length === 0 ? (
                  <div className="ba-stock-empty">
                    ยังไม่มีรายการในสต็อกนี้ พิมพ์เพิ่มด้านบน นำเข้าไฟล์ .txt/.csv หรือสลับไปโหมด "วางหลายบรรทัด" ได้เลย
                  </div>
                ) : (
                  <div className="ba-stock-items-grid">
                    {currentLines.map((item, idx) => {
                      if (stockFilter.trim() && !item.toLowerCase().includes(stockFilter.trim().toLowerCase())) return null;
                      return (
                        <div className="ba-stock-item-card" key={`${idx}-${item.slice(0, 12)}`}>
                          <span className="ba-stock-idx">#{idx + 1}</span>
                          <code className="ba-stock-code">{item}</code>
                          <div className="ba-stock-item-btns">
                            <button
                              type="button"
                              className="ba-copy-mini"
                              title="คัดลอก"
                              onClick={() => { void navigator.clipboard.writeText(item); notify("คัดลอกรายการสต็อกแล้ว"); }}
                            >
                              <Copy size={12} />
                            </button>
                            <button
                              type="button"
                              className="ba-copy-mini danger"
                              title="ลบรายการนี้"
                              onClick={() => removeStockAt(idx)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <label className="ba-stock-textarea-wrap">
                <textarea
                  className="ba-stock-textarea"
                  rows={10}
                  value={linesText}
                  onChange={(e) => setLinesText(e.target.value)}
                  placeholder={"ไอดีxxx รหัส:xxx\nไอดีyyy รหัส:yyy\nเกลือ"}
                />
              </label>
            )}

            <div className="ba-stock-actions">
              <button
                type="button"
                className="admin-date-btn"
                onClick={() => setLinesText(Array.from(new Set(currentLines)).join("\n"))}
              >
                ตัดบรรทัดซ้ำ
              </button>
              <button type="button" className="admin-date-btn" onClick={() => setLinesText("")}>
                ล้างทั้งหมด
              </button>
              <button type="button" className="game-settings-save" onClick={() => void handleSave()} disabled={busy}>
                {busy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกสต็อก
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

export function FinanceAndCodesPanel({
  settings,
  topups,
  onSettingsSaved,
  onTopupUpdated,
  notify,
}: {
  settings: AdminSettings;
  topups: AdminTopup[];
  onSettingsSaved: (next: AdminSettings) => void;
  onTopupUpdated: () => void;
  notify: (msg: string, error?: boolean) => void;
}) {
  const [subTab, setSubTab] = useState<"truemoney" | "codes">("truemoney");
  const [phone, setPhone] = useState(settings.truewalletPhone ?? "");
  const [phoneBusy, setPhoneBusy] = useState(false);

  const [codes, setCodes] = useState<PromoCodeRecord[]>([]);
  const [redemptions, setRedemptions] = useState<CodeRedemptionRecord[]>([]);
  const [codesLoading, setCodesLoading] = useState(true);
  const [codeBusy, setCodeBusy] = useState(false);

  const [codeStr, setCodeStr] = useState("");
  const [codeType, setCodeType] = useState<PromoCodeType>("wallet_credit");
  const [codeValue, setCodeValue] = useState("20");
  const [maxUses, setMaxUses] = useState("50");
  const [perUserLimit, setPerUserLimit] = useState("1");
  const [expiresAt, setExpiresAt] = useState("");
  const [codeNote, setCodeNote] = useState("");

  useEffect(() => {
    setPhone(settings.truewalletPhone ?? "");
  }, [settings.truewalletPhone]);

  const loadCodes = async () => {
    setCodesLoading(true);
    try {
      const res = await bluearcApi.admin.codes();
      setCodes(res.codes || []);
      setRedemptions(res.redemptions || []);
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setCodesLoading(false);
    }
  };

  useEffect(() => {
    void loadCodes();
  }, []);

  const totalIncoming = topups
    .filter((t) => t.status === "success" && typeof t.amount === "number")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const successCount = topups.filter((t) => t.status === "success").length;
  const pendingCount = topups.filter((t) => t.status === "processing" || t.status === "unknown").length;

  const savePhone = async (e: FormEvent) => {
    e.preventDefault();
    setPhoneBusy(true);
    try {
      const saved = await bluearcApi.admin.saveSettings({
        truewalletPhone: phone.trim(),
        media: settings.media,
      });
      onSettingsSaved(saved);
      notify("บันทึกเบอร์รับเงิน TrueMoney แล้ว");
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setPhoneBusy(false);
    }
  };

  const generateRandomCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "BA-";
    for (let i = 0; i < 6; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    setCodeStr(out);
  };

  const createCode = async (e: FormEvent) => {
    e.preventDefault();
    setCodeBusy(true);
    try {
      const res = await bluearcApi.admin.saveCode({
        code: codeStr.trim().toUpperCase(),
        type: codeType,
        value: Number(codeValue),
        maxUses: Math.max(0, Number(maxUses) || 0),
        perUserLimit: Math.max(0, Number(perUserLimit) ?? 1),
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        enabled: true,
        note: codeNote.trim(),
      });
      setCodes(res.codes || []);
      setCodeStr("");
      setCodeNote("");
      notify("สร้างโค้ดใหม่เรียบร้อยแล้ว");
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setCodeBusy(false);
    }
  };

  const toggleCodeEnabled = async (item: PromoCodeRecord) => {
    try {
      const res = await bluearcApi.admin.saveCode({ ...item, enabled: !item.enabled });
      setCodes(res.codes || []);
    } catch (cause) {
      notify(errMsg(cause), true);
    }
  };

  const removeCode = async (id: string) => {
    try {
      const res = await bluearcApi.admin.deleteCode(id);
      setCodes(res.codes || []);
      notify("ลบโค้ดแล้ว");
    } catch (cause) {
      notify(errMsg(cause), true);
    }
  };

  const codeTypeLabel: Record<PromoCodeType, string> = {
    wallet_credit: "แจกเงินเข้า Wallet",
    discount_percent: "ส่วนลด (%)",
    discount_fixed: "ส่วนลด (บาท)",
    free_spin: "สุ่มมินิเกมฟรี (ครั้ง)",
  };

  return (
    <div className="ba-extra-stack">
      <div className="ba-subtabs">
        <button type="button" className={subTab === "truemoney" ? "ba-subtab is-active" : "ba-subtab"} onClick={() => setSubTab("truemoney")}>
          <Wallet size={15} /> การเงิน & TrueMoney
        </button>
        <button type="button" className={subTab === "codes" ? "ba-subtab is-active" : "ba-subtab"} onClick={() => setSubTab("codes")}>
          <Ticket size={15} /> สร้างและจัดการโค้ด ({codes.length})
        </button>
      </div>

      {subTab === "truemoney" && (
        <div className="ba-extra-stack">
          <div className="ba-finance-kpis">
            <div className="admin-card ba-kpi-mini">
              <span>ยอดเงินเข้าทั้งหมด (TrueMoney)</span>
              <b>{money(totalIncoming)}</b>
            </div>
            <div className="admin-card ba-kpi-mini">
              <span>รายการเติมเงินสำเร็จ</span>
              <b>{successCount} รายการ</b>
            </div>
            <div className="admin-card ba-kpi-mini">
              <span>รายการรอตรวจสอบ</span>
              <b>{pendingCount} รายการ</b>
            </div>
          </div>

          <section className="admin-card">
            <div className="admin-card-heading">
              <div>
                <h2>ตั้งค่าเบอร์รับเงิน TrueMoney Gift</h2>
                <p>แก้ไขเบอร์โทรศัพท์สำหรับรับเงินจากซองอั่งเปาของลูกค้า</p>
              </div>
              <Coins size={18} className="ba-blue-icon" />
            </div>
            <form className="ba-phone-card-form" onSubmit={(e) => void savePhone(e)}>
              <div className="ba-phone-input-shell">
                <span className="ba-phone-prefix">TH +66</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08X-XXX-XXXX"
                  maxLength={16}
                />
              </div>
              <button type="submit" className="game-settings-save" disabled={phoneBusy}>
                {phoneBusy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกเบอร์รับเงิน
              </button>
            </form>
          </section>

          <section className="admin-card">
            <div className="admin-card-heading">
              <div>
                <h2>ประวัติยอดเงินเข้าย้อนหลัง</h2>
                <p>แสดงประวัติการเติมเงิน TrueMoney ทั้งหมด</p>
              </div>
              <button type="button" className="admin-date-btn" onClick={onTopupUpdated}>
                <RefreshCw size={14} /> รีเฟรช
              </button>
            </div>
            {topups.length === 0 ? (
              <p className="ba-help-copy">ยังไม่มีรายการเติมเงินเข้ามา</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table ba-data-table">
                  <thead>
                    <tr>
                      <th>ลูกค้า</th>
                      <th>สถานะ</th>
                      <th>ยอดเงิน</th>
                      <th>รายละเอียด</th>
                      <th>วันที่</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topups.map((t) => (
                      <tr key={t.id}>
                        <td>{t.email || "ไม่ระบุ"}</td>
                        <td><span className={`ba-state-chip ${t.status}`}>{t.status}</span></td>
                        <td><b>{t.amount != null ? money(t.amount) : "—"}</b></td>
                        <td>{t.message || "—"}</td>
                        <td>{dateTime(t.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "codes" && (
        <div className="ba-extra-stack">
          <section className="admin-card">
            <div className="admin-card-heading">
              <div>
                <h2>สร้างโค้ดใหม่ (แจกเงิน / ส่วนลด / สุ่มมินิเกมฟรี)</h2>
                <p>กำหนดจำนวนสิทธิ์ วันหมดอายุ และจำกัด 1 โค้ดต่อ 1 บัญชีได้ทันที</p>
              </div>
              <Ticket size={18} className="ba-blue-icon" />
            </div>

            <form className="ba-code-form-pro" onSubmit={(e) => void createCode(e)}>
              <div className="ba-code-type-grid">
                {([
                  { id: "wallet_credit", title: "แจกเงินเข้ากระเป๋า", desc: "เติมเงินให้ลูกค้าทันที", icon: <Wallet size={16} /> },
                  { id: "discount_percent", title: "โค้ดส่วนลด (%)", desc: "ลดเป็นเปอร์เซ็นต์ทั้งออเดอร์", icon: <Percent size={16} /> },
                  { id: "discount_fixed", title: "โค้ดส่วนลด (บาท)", desc: "ลดราคาเป็นจำนวนเงิน", icon: <Coins size={16} /> },
                  { id: "free_spin", title: "โค้ดสุ่มมินิเกมฟรี", desc: "เพิ่มสิทธิ์สุ่มฟรีให้ลูกค้า", icon: <Sparkles size={16} /> },
                ] as const).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={codeType === t.id ? "ba-code-type-card is-selected" : "ba-code-type-card"}
                    onClick={() => setCodeType(t.id)}
                  >
                    <span className="ba-code-type-icon">{t.icon}</span>
                    <span>
                      <b>{t.title}</b>
                      <small>{t.desc}</small>
                    </span>
                  </button>
                ))}
              </div>

              <div className="ba-code-form">
                <label className="ba-mg-full">
                  <span>รหัสโค้ด</span>
                  <div className="ba-code-input-row">
                    <input
                      required
                      value={codeStr}
                      onChange={(e) => setCodeStr(e.target.value.toUpperCase())}
                      placeholder="พิมพ์รหัสโค้ด เช่น WELCOME50"
                      maxLength={40}
                    />
                    <button type="button" className="ba-gen-code-btn" onClick={generateRandomCode}>
                      <Sparkles size={14} /> สุ่มโค้ดอัตโนมัติ
                    </button>
                  </div>
                </label>

                <label>
                  <span>{codeType === "discount_percent" ? "เปอร์เซ็นต์ส่วนลด" : codeType === "free_spin" ? "จำนวนครั้งที่สุ่มฟรี" : "จำนวนเงิน"}</span>
                  <div className="ba-suffix-input">
                    <input
                      type="number"
                      required
                      min={1}
                      max={codeType === "discount_percent" ? 100 : undefined}
                      step={codeType === "free_spin" ? "1" : "0.01"}
                      value={codeValue}
                      onChange={(e) => setCodeValue(e.target.value)}
                    />
                    <span>{codeType === "discount_percent" ? "%" : codeType === "free_spin" ? "ครั้ง" : "บาท"}</span>
                  </div>
                </label>

                <label>
                  <span>จำกัดจำนวนคนใช้ทั้งหมด (0 = ไม่จำกัด)</span>
                  <div className="ba-suffix-input">
                    <input type="number" min={0} step="1" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
                    <span>คน</span>
                  </div>
                </label>

                <label>
                  <span>จำกัดต่อ 1 บัญชี (0 = ไม่จำกัด)</span>
                  <div className="ba-suffix-input">
                    <input type="number" min={0} step="1" value={perUserLimit} onChange={(e) => setPerUserLimit(e.target.value)} />
                    <span>ครั้ง</span>
                  </div>
                </label>

                <label>
                  <span>วันหมดอายุ (เว้นว่าง = ใช้ได้ตลอด)</span>
                  <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
                </label>

                <label className="ba-mg-full">
                  <span>โน้ตช่วยจำ (ไม่บังคับ)</span>
                  <input value={codeNote} onChange={(e) => setCodeNote(e.target.value)} placeholder="เช่น โค้ดต้อนรับสมาชิกใหม่" maxLength={140} />
                </label>
              </div>

              <div className="ba-code-preview-ticket">
                <div>
                  <small>ตัวอย่างโค้ดที่จะสร้าง</small>
                  <strong>{codeStr || "NEWCODE"}</strong>
                </div>
                <span>
                  {codeTypeLabel[codeType]} · <b>{codeValue || "0"}{codeType === "discount_percent" ? "%" : codeType === "free_spin" ? " ครั้ง" : " บาท"}</b> · {Number(maxUses) === 0 ? "ไม่จำกัดคน" : `สูงสุด ${maxUses} คน`} · {Number(perUserLimit) === 0 ? "ใช้ซ้ำได้" : `${perUserLimit} ครั้ง/บัญชี`}
                </span>
                <button type="submit" className="game-settings-save" disabled={codeBusy}>
                  {codeBusy ? <LoaderCircle size={15} className="ba-spin" /> : <Plus size={15} />} สร้างโค้ดนี้เลย
                </button>
              </div>
            </form>
          </section>

          <section className="admin-card">
            <div className="admin-card-heading">
              <div>
                <h2>รายการโค้ดทั้งหมด ({codes.length})</h2>
                <p>ดูจำนวนคนใช้ เปิด/ปิด หรือลบโค้ดได้จากตารางนี้</p>
              </div>
              <button type="button" className="admin-date-btn" onClick={() => void loadCodes()} disabled={codesLoading}>
                <RefreshCw size={14} className={codesLoading ? "ba-spin" : ""} /> รีเฟรช
              </button>
            </div>
            {codes.length === 0 ? (
              <p className="ba-help-copy">ยังไม่มีโค้ดที่สร้างไว้</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table ba-data-table">
                  <thead>
                    <tr>
                      <th>โค้ด</th>
                      <th>ประเภท</th>
                      <th>มูลค่า</th>
                      <th>ใช้ไปแล้ว</th>
                      <th>ต่อบัญชี</th>
                      <th>หมดอายุ</th>
                      <th>สถานะ</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {codes.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <b>{c.code}</b>
                          <button type="button" className="ba-copy-mini" onClick={() => { void navigator.clipboard.writeText(c.code); notify(`คัดลอกโค้ด ${c.code} แล้ว`); }}>
                            <Copy size={12} />
                          </button>
                        </td>
                        <td>{codeTypeLabel[c.type]}</td>
                        <td><b>{c.type === "discount_percent" ? `${c.value}%` : c.type === "free_spin" ? `${c.value} ครั้ง` : money(c.value)}</b></td>
                        <td>{c.usedCount} / {c.maxUses === 0 ? "∞" : c.maxUses}</td>
                        <td>{c.perUserLimit === 0 ? "ไม่จำกัด" : `${c.perUserLimit} ครั้ง`}</td>
                        <td>{c.expiresAt ? dateTime(c.expiresAt) : "ไม่มีกำหนด"}</td>
                        <td>
                          <button type="button" className={`ba-state-chip ${c.enabled ? "success" : "neutral"}`} onClick={() => void toggleCodeEnabled(c)}>
                            {c.enabled ? "เปิดใช้งาน" : "ปิดอยู่"}
                          </button>
                        </td>
                        <td>
                          <button type="button" className="icon-button" onClick={() => void removeCode(c.id)} aria-label="ลบโค้ด">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {redemptions.length > 0 && (
            <section className="admin-card">
              <div className="admin-card-heading">
                <div>
                  <h2>ประวัติการใส่โค้ดล่าสุด</h2>
                  <p>ตรวจสอบว่าบัญชีไหนใช้โค้ดอะไรไปบ้าง</p>
                </div>
              </div>
              <div className="ba-record-list">
                {redemptions.slice(0, 20).map((r) => (
                  <div className="ba-record-row" key={r.id}>
                    <div className="ba-record-head">
                      <span className="history-icon"><Ticket size={15} /></span>
                      <div className="ba-record-main">
                        <b>{r.email} ใช้โค้ด {r.code}</b>
                        <small>{codeTypeLabel[r.type]} · มูลค่า {r.value}</small>
                      </div>
                      <small>{dateTime(r.createdAt)}</small>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export function NotificationsPanel({ notify }: { notify: (msg: string, error?: boolean) => void }) {
  const [config, setConfig] = useState<NotificationConfig>({
    discordWebhookUrl: "",
    notifyOrder: true,
    notifyTopup: true,
    notifyCode: true,
    notifyMiniGame: true,
    notifyLowStock: true,
  });
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await bluearcApi.admin.notifications();
      setConfig(res.config);
      setItems(res.notifications || []);
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await bluearcApi.admin.saveNotifications(config);
      notify("บันทึกการตั้งค่าการแจ้งเตือนแล้ว");
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setBusy(false);
    }
  };

  const testWebhook = async () => {
    setBusy(true);
    try {
      await bluearcApi.admin.testNotification(config.discordWebhookUrl);
      notify("ส่งข้อความทดสอบไปยัง Discord สำเร็จแล้ว!");
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setBusy(false);
    }
  };

  const markRead = async (clear = false) => {
    try {
      const res = await bluearcApi.admin.markNotificationsRead(clear);
      setItems(res.notifications || []);
      notify(clear ? "ล้างการแจ้งเตือนแล้ว" : "ทำเครื่องหมายว่าอ่านทั้งหมดแล้ว");
    } catch (cause) {
      notify(errMsg(cause), true);
    }
  };

  return (
    <div className="ba-extra-stack">
      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>แจ้งเตือนเข้า Discord Webhook</h2>
            <p>รับแจ้งเตือนทันทีเมื่อมีลูกค้าสั่งซื้อ เติมเงิน TrueMoney แลกโค้ด เล่นมินิเกม หรือสต็อกใกล้หมด</p>
          </div>
          <Bell size={18} className="ba-blue-icon" />
        </div>

        <form className="ba-notif-form" onSubmit={(e) => void saveConfig(e)}>
          <label className="ba-notif-field">
            <span>Discord Webhook URL</span>
            <input
              type="url"
              value={config.discordWebhookUrl}
              onChange={(e) => setConfig({ ...config, discordWebhookUrl: e.target.value })}
              placeholder="https://discord.com/api/webhooks/..."
            />
          </label>

          <div className="ba-notif-checks">
            <label className="ba-notif-toggle-card"><input type="checkbox" checked={config.notifyOrder} onChange={(e) => setConfig({ ...config, notifyOrder: e.target.checked })} /> <span>แจ้งเตือนเมื่อมีออเดอร์ใหม่</span></label>
            <label className="ba-notif-toggle-card"><input type="checkbox" checked={config.notifyTopup} onChange={(e) => setConfig({ ...config, notifyTopup: e.target.checked })} /> <span>แจ้งเตือนเมื่อมีการเติมเงิน TrueMoney</span></label>
            <label className="ba-notif-toggle-card"><input type="checkbox" checked={config.notifyCode} onChange={(e) => setConfig({ ...config, notifyCode: e.target.checked })} /> <span>แจ้งเตือนเมื่อมีการแลกโค้ด</span></label>
            <label className="ba-notif-toggle-card"><input type="checkbox" checked={config.notifyMiniGame} onChange={(e) => setConfig({ ...config, notifyMiniGame: e.target.checked })} /> <span>แจ้งเตือนเมื่อมีคนเล่นมินิเกม</span></label>
            <label className="ba-notif-toggle-card"><input type="checkbox" checked={config.notifyLowStock} onChange={(e) => setConfig({ ...config, notifyLowStock: e.target.checked })} /> <span>แจ้งเตือนเมื่อสต็อกเหลือ &le; 3 ชิ้น</span></label>
          </div>

          <div className="ba-mg-actions ba-mg-full">
            <button type="button" className="admin-date-btn" onClick={() => void testWebhook()} disabled={busy || !config.discordWebhookUrl}>
              <Send size={14} /> ทดสอบส่ง Discord
            </button>
            <button type="submit" className="game-settings-save" disabled={busy}>
              {busy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกการแจ้งเตือน
            </button>
          </div>
        </form>
      </section>

      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>ประวัติแจ้งเตือนในระบบ ({items.length})</h2>
            <p>รายการเหตุการณ์ล่าสุดที่เกิดขึ้นในร้าน</p>
          </div>
          <div className="ba-mg-actions">
            <button type="button" className="admin-date-btn" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={14} className={loading ? "ba-spin" : ""} /> รีเฟรช
            </button>
            {items.length > 0 && (
              <>
                <button type="button" className="admin-date-btn" onClick={() => void markRead(false)}>อ่านทั้งหมด</button>
                <button type="button" className="admin-date-btn" onClick={() => void markRead(true)}>ล้างรายการ</button>
              </>
            )}
          </div>
        </div>

        {items.length === 0 ? (
          <p className="ba-help-copy">ยังไม่มีรายการแจ้งเตือน</p>
        ) : (
          <div className="ba-record-list">
            {items.map((item) => (
              <div className={`ba-record-row ${item.read ? "" : "ba-notif-unread"}`} key={item.id}>
                <div className="ba-record-head">
                  <span className="history-icon"><Bell size={15} /></span>
                  <div className="ba-record-main">
                    <b>{item.title}</b>
                    <small>{item.detail}</small>
                  </div>
                  <small>{dateTime(item.createdAt)}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

const themePresets: { name: string; primaryColor: string; accentColor: string; textColor: string; mutedTextColor: string; surfaceMode: "light" | "dark" }[] = [
  { name: "BlueArc Classic", primaryColor: "#0b5ca8", accentColor: "#168ce0", textColor: "#0f172a", mutedTextColor: "#475569", surfaceMode: "light" },
  { name: "Midnight Neon", primaryColor: "#0ea5e9", accentColor: "#38bdf8", textColor: "#f8fafc", mutedTextColor: "#cbd5e1", surfaceMode: "dark" },
  { name: "Emerald Cyber", primaryColor: "#059669", accentColor: "#10b981", textColor: "#ecfdf5", mutedTextColor: "#a7f3d0", surfaceMode: "dark" },
  { name: "Royal Violet", primaryColor: "#6d28d9", accentColor: "#8b5cf6", textColor: "#f5f3ff", mutedTextColor: "#ddd6fe", surfaceMode: "dark" },
];

export function ThemeStudioPanel({
  settings,
  onSaved,
  notify,
}: {
  settings: AdminSettings;
  onSaved: (next: AdminSettings) => void;
  notify: (msg: string, error?: boolean) => void;
}) {
  const [theme, setTheme] = useState<StoreThemeConfig>(() => parseStoreTheme(settings.media));
  const [menus, setMenus] = useState<StoreMenuItemConfig[]>(() => parseStoreMenus(settings.media));
  const [newMenuLabel, setNewMenuLabel] = useState("");
  const [newMenuUrl, setNewMenuUrl] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTheme(parseStoreTheme(settings.media));
    setMenus(parseStoreMenus(settings.media));
  }, [settings]);

  const saveTheme = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const saved = await bluearcApi.admin.saveSettings({
        truewalletPhone: settings.truewalletPhone ?? "",
        media: { ...settings.media, __theme: theme, __menus: menus },
      });
      onSaved(saved);
      notify("บันทึกธีมและเมนูหน้าร้านเรียบร้อยแล้ว");
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setBusy(false);
    }
  };

  const addCustomMenu = () => {
    if (!newMenuLabel.trim()) return;
    setMenus((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}`,
        label: newMenuLabel.trim(),
        visible: true,
        customUrl: newMenuUrl.trim() || "#catalog",
      },
    ]);
    setNewMenuLabel("");
    setNewMenuUrl("");
  };

  return (
    <div className="ba-extra-stack">
      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>ตกแต่งเว็บ ธีม โลโก้ และแบนเนอร์</h2>
            <p>ปรับเปลี่ยนชื่อร้าน โลโก้ แบนเนอร์หน้าแรก สีธีม และโหมดสว่าง/มืดได้ทั้งหมด</p>
          </div>
          <Palette size={18} className="ba-blue-icon" />
        </div>

        <div className="ba-theme-presets">
          {themePresets.map((preset) => (
            <button
              type="button"
              key={preset.name}
              className="ba-theme-preset-btn"
              onClick={() => setTheme((prev) => ({
                ...prev,
                primaryColor: preset.primaryColor,
                accentColor: preset.accentColor,
                textColor: preset.textColor,
                mutedTextColor: preset.mutedTextColor,
                surfaceMode: preset.surfaceMode,
              }))}
            >
              <span className="ba-preset-dot" style={{ background: preset.primaryColor }} />
              <span>{preset.name}</span>
            </button>
          ))}
        </div>

        <form className="ba-code-form" onSubmit={(e) => void saveTheme(e)}>
          <label>
            <span>ชื่อร้าน / แบรนด์</span>
            <input value={theme.brandName} onChange={(e) => setTheme({ ...theme, brandName: e.target.value })} maxLength={40} />
          </label>

          <div className="ba-field-stack">
            <span>โหมดพื้นหลังหน้าร้าน</span>
            <CustomSelect
              title="เลือกโหมดพื้นหลังหน้าร้าน"
              value={theme.surfaceMode}
              onChange={(val) => setTheme({ ...theme, surfaceMode: val as "light" | "dark" })}
              options={[
                { value: "light", label: "โหมดสว่าง (Light Store)", hint: "พื้นหลังสว่าง สบายตา" },
                { value: "dark", label: "โหมดมืด (Dark Gaming Store)", hint: "โทนมืดสไตล์เกมมิ่ง" },
              ]}
            />
          </div>

          <label>
            <span>สีหลัก (Primary Color)</span>
            <div className="ba-color-row">
              <input type="color" value={theme.primaryColor} onChange={(e) => setTheme({ ...theme, primaryColor: e.target.value })} />
              <input value={theme.primaryColor} onChange={(e) => setTheme({ ...theme, primaryColor: e.target.value })} maxLength={7} />
            </div>
          </label>

          <label>
            <span>สีไฮไลต์ (Accent Color)</span>
            <div className="ba-color-row">
              <input type="color" value={theme.accentColor} onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })} />
              <input value={theme.accentColor} onChange={(e) => setTheme({ ...theme, accentColor: e.target.value })} maxLength={7} />
            </div>
          </label>

          <label>
            <span>สีตัวอักษรหลัก (Text Color)</span>
            <div className="ba-color-row">
              <input type="color" value={theme.textColor || (theme.surfaceMode === "dark" ? "#f8fafc" : "#0f172a")} onChange={(e) => setTheme({ ...theme, textColor: e.target.value })} />
              <input value={theme.textColor || (theme.surfaceMode === "dark" ? "#f8fafc" : "#0f172a")} onChange={(e) => setTheme({ ...theme, textColor: e.target.value })} maxLength={7} />
            </div>
          </label>

          <label>
            <span>สีตัวอักษรรอง (Muted Text)</span>
            <div className="ba-color-row">
              <input type="color" value={theme.mutedTextColor || (theme.surfaceMode === "dark" ? "#cbd5e1" : "#475569")} onChange={(e) => setTheme({ ...theme, mutedTextColor: e.target.value })} />
              <input value={theme.mutedTextColor || (theme.surfaceMode === "dark" ? "#cbd5e1" : "#475569")} onChange={(e) => setTheme({ ...theme, mutedTextColor: e.target.value })} maxLength={7} />
            </div>
          </label>

          <div className="ba-mg-full ba-layout-map">
            <div className="ba-layout-map-head">
              <strong>แผนผังตำแหน่งภาพบนหน้าร้าน (ดูจุดแสดงผลก่อนอัปโหลด)</strong>
              <span>แต่ละช่องด้านล่างจะแสดงตามตำแหน่งในแผนผังนี้</span>
            </div>
            <div className="ba-layout-wireframe">
              <div className="ba-wf-nav"><span>① โลโก้ร้าน (1:1)</span><span>แถบเมนู &amp; ข้อความวิ่ง</span></div>
              <div className="ba-wf-hero"><span>ข้อความต้อนรับ + สถิติร้าน 4 ช่อง</span></div>
              <div className="ba-wf-banner">② แบนเนอร์หน้าแรก (4:1 · 2000×500)</div>
              <div className="ba-wf-tiles">
                <span>③ การ์ด #1 (2:1)</span><span>③ การ์ด #2 (2:1)</span><span>③ การ์ด #3 (2:1)</span><span>③ การ์ด #4 (2:1)</span>
              </div>
              <div className="ba-wf-footer"><span>④ พื้นหลังหน้าเว็บ (16:9 / 3:4 / 9:16)</span><span>⑤ ป๊อปอัปประกาศ (1:1)</span></div>
            </div>
          </div>

          <div className="ba-mg-full ba-field-stack">
            <span>โลโก้ร้าน / ไอคอนแบรนด์ <em className="ba-ratio-badge">1:1 (512×512)</em> <em className="ba-slot-pos">① มุมซ้ายบนแถบเมนู</em></span>
            <ImageUploadInput
              value={theme.logoUrl}
              onChange={(val) => setTheme({ ...theme, logoUrl: val })}
              placeholder="วางลิงก์โลโก้ หรืออัปโหลดภาพ 1:1 จากเครื่อง"
              maxWidth={800}
            />
          </div>

          <div className="ba-mg-full ba-field-stack">
            <span>ภาพสไลด์หน้าแรก (Banner Slider) <em className="ba-ratio-badge">4:1 (2000×500)</em> <em className="ba-slot-pos">② แบนเนอร์ใหญ่ใต้สถิติร้าน</em></span>
            <ImageUploadInput
              value={theme.heroBannerUrl}
              onChange={(val) => setTheme({ ...theme, heroBannerUrl: val })}
              placeholder="วางลิงก์แบนเนอร์ หรืออัปโหลดภาพ 4:1 จากเครื่อง"
              maxWidth={2000}
            />
          </div>

          <div className="ba-mg-full ba-field-stack">
            <span>พื้นหลังหลัก / รายการประกาศ (Desktop) <em className="ba-ratio-badge">16:9 (1920×1080 หรือ 1280×720 px)</em></span>
            <ImageUploadInput
              value={theme.desktopBgUrl || ""}
              onChange={(val) => setTheme({ ...theme, desktopBgUrl: val })}
              placeholder="วางลิงก์หรืออัปโหลดภาพ 16:9 สำหรับหน้าจอคอม"
              maxWidth={1920}
            />
          </div>

          <div className="ba-field-stack">
            <span>พื้นหลังหลัก (Tablet) <em className="ba-ratio-badge">3:4 (1024×1366 px)</em></span>
            <ImageUploadInput
              value={theme.tabletBgUrl || ""}
              onChange={(val) => setTheme({ ...theme, tabletBgUrl: val })}
              placeholder="ภาพแนวตั้ง 3:4 สำหรับแท็บเล็ต"
              maxWidth={1024}
            />
          </div>

          <div className="ba-field-stack">
            <span>พื้นหลังหลัก (Mobile) <em className="ba-ratio-badge">9:16 (1080×1920 px)</em></span>
            <ImageUploadInput
              value={theme.mobileBgUrl || ""}
              onChange={(val) => setTheme({ ...theme, mobileBgUrl: val })}
              placeholder="ภาพแนวตั้ง 9:16 สำหรับมือถือ"
              maxWidth={1080}
            />
          </div>

          <div className="ba-field-stack">
            <span>ประกาศด้านข้าง <em className="ba-ratio-badge">1:2 (500×1000 px)</em></span>
            <ImageUploadInput
              value={theme.sideBannerUrl || ""}
              onChange={(val) => setTheme({ ...theme, sideBannerUrl: val })}
              placeholder="ภาพแนวตั้ง 1:2"
              maxWidth={500}
            />
          </div>

          <div className="ba-field-stack">
            <span>ภาพปุ่มช่วยเหลือ <em className="ba-ratio-badge">2:1 (1000×500 px)</em></span>
            <ImageUploadInput
              value={theme.helpBannerUrl || ""}
              onChange={(val) => setTheme({ ...theme, helpBannerUrl: val })}
              placeholder="ภาพแนวนอน 2:1"
              maxWidth={1000}
            />
          </div>

          <div className="ba-mg-full ba-field-stack">
            <span>ภาพป๊อปอัปประกาศหน้าแรก <em className="ba-ratio-badge">1:1 (1000×1000)</em> <em className="ba-slot-pos">⑤ เด้งขึ้นมาตอนเปิดเว็บ</em></span>
            <ImageUploadInput
              value={theme.popupBannerUrl || ""}
              onChange={(val) => setTheme({ ...theme, popupBannerUrl: val })}
              placeholder="ภาพป๊อปอัปประกาศ 1:1 (ถ้ามี)"
              maxWidth={1000}
            />
          </div>

          <label className="ba-mg-full">
            <span>ข้อความแถบบนสุด (Top Bar)</span>
            <input value={theme.toplineText} onChange={(e) => setTheme({ ...theme, toplineText: e.target.value })} maxLength={140} />
          </label>

          <label className="ba-mg-full">
            <span>ข้อความวิ่งใต้แถบเมนู (Marquee Bar)</span>
            <input
              value={theme.marqueeText || ""}
              onChange={(e) => setTheme({ ...theme, marqueeText: e.target.value })}
              placeholder="เช่น บริการขายสินค้าดิจิทัล 24 ชม. · เติมเงินเข้าทันที"
              maxLength={200}
            />
          </label>

          <div className="ba-field-stack">
            <span>เอฟเฟกต์ Particle ลอยบนหน้าร้าน</span>
            <CustomSelect
              title="เลือกเอฟเฟกต์ Particle"
              value={theme.particleMode || "sparkles"}
              onChange={(val) => setTheme({ ...theme, particleMode: val as "none" | "sparkles" | "gaming" | "snow" })}
              options={[
                { value: "sparkles", label: "ประกายไฟ & ดาววิบวับ (แนะนำ)", hint: "ดูมีชีวิตชีวา ไม่บังเนื้อหา" },
                { value: "gaming", label: "ไอคอนเกม & เหรียญลอย", hint: "สไตล์ร้านเกมมิ่ง" },
                { value: "snow", label: "ละอองหิมะนุ่มๆ", hint: "มินิมอล สบายตา" },
                { value: "none", label: "ปิดเอฟเฟกต์ Particle", hint: "แสดงเฉพาะพื้นหลังปกติ" },
              ]}
            />
          </div>

          <label className="ba-notif-toggle ba-mg-full" style={{ paddingTop: 6 }}>
            <input
              type="checkbox"
              checked={theme.showRecentPurchases !== false}
              onChange={(e) => setTheme({ ...theme, showRecentPurchases: e.target.checked })}
            />
            <span>แสดงแจ้งเตือน "ซื้อล่าสุด" มุมขวาล่างหน้าร้าน</span>
          </label>

          <div className="ba-mg-full ba-field-stack">
            <span>ภาพการ์ดทางลัด 4 ช่องใต้แบนเนอร์ <em className="ba-ratio-badge">2:1 (1000×500 px)</em></span>
            <div className="ba-quicktiles-grid">
              {(theme.quickTiles && theme.quickTiles.length > 0 ? theme.quickTiles : defaultQuickTiles).map((tile, idx) => (
                <div className="ba-quicktile-card" key={tile.id || idx}>
                  <strong>การ์ดทางลัด #{idx + 1}</strong>
                  <input
                    value={tile.title}
                    onChange={(e) => {
                      const base = [...(theme.quickTiles && theme.quickTiles.length > 0 ? theme.quickTiles : defaultQuickTiles)];
                      base[idx] = { ...base[idx], title: e.target.value };
                      setTheme({ ...theme, quickTiles: base });
                    }}
                    placeholder="ชื่อการ์ด"
                    maxLength={40}
                  />
                  <input
                    value={tile.subtitle}
                    onChange={(e) => {
                      const base = [...(theme.quickTiles && theme.quickTiles.length > 0 ? theme.quickTiles : defaultQuickTiles)];
                      base[idx] = { ...base[idx], subtitle: e.target.value };
                      setTheme({ ...theme, quickTiles: base });
                    }}
                    placeholder="คำโปรยสั้นๆ"
                    maxLength={60}
                  />
                  <CustomSelect
                    title={`การทำงานการ์ด #${idx + 1}`}
                    value={tile.action}
                    onChange={(val) => {
                      const base = [...(theme.quickTiles && theme.quickTiles.length > 0 ? theme.quickTiles : defaultQuickTiles)];
                      base[idx] = { ...base[idx], action: val as typeof tile.action };
                      setTheme({ ...theme, quickTiles: base });
                    }}
                    options={[
                      { value: "catalog", label: "เลื่อนไปดูสินค้าทั้งหมด" },
                      { value: "wallet", label: "เปิดหน้าเติมเงิน / ใส่โค้ด" },
                      { value: "orders", label: "เปิดหน้าเช็กออเดอร์" },
                      { value: "minigame", label: "เปิดหมวดมินิเกม" },
                      { value: "support", label: "ติดต่อแอดมิน" },
                      { value: "url", label: "เปิดลิงก์ภายนอก" },
                    ]}
                  />
                  {tile.action === "url" && (
                    <input
                      value={tile.customUrl || ""}
                      onChange={(e) => {
                        const base = [...(theme.quickTiles && theme.quickTiles.length > 0 ? theme.quickTiles : defaultQuickTiles)];
                        base[idx] = { ...base[idx], customUrl: e.target.value };
                        setTheme({ ...theme, quickTiles: base });
                      }}
                      placeholder="https://..."
                    />
                  )}
                  <ImageUploadInput
                    value={tile.imageUrl || ""}
                    onChange={(val) => {
                      const base = [...(theme.quickTiles && theme.quickTiles.length > 0 ? theme.quickTiles : defaultQuickTiles)];
                      base[idx] = { ...base[idx], imageUrl: val };
                      setTheme({ ...theme, quickTiles: base });
                    }}
                    placeholder="ภาพ 2:1 (1000×500 px)"
                    maxWidth={1000}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="ba-mg-full ba-field-stack">
            <span>สไลด์ป๊อปอัปประกาศเพิ่มเติม (เลื่อนซ้าย/ขวา) <em className="ba-ratio-badge">1:1 (1000×1000 px)</em></span>
            <div className="ba-slides-list">
              {(theme.popupSlides || []).map((slideUrl, sIdx) => (
                <div className="ba-slide-row" key={sIdx}>
                  <ImageUploadInput
                    value={slideUrl}
                    onChange={(val) => {
                      const next = [...(theme.popupSlides || [])];
                      next[sIdx] = val;
                      setTheme({ ...theme, popupSlides: next });
                    }}
                    placeholder={`ภาพสไลด์ #${sIdx + 2} (1:1)`}
                    maxWidth={1000}
                  />
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setTheme({ ...theme, popupSlides: (theme.popupSlides || []).filter((_, i) => i !== sIdx) })}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="admin-date-btn"
                onClick={() => setTheme({ ...theme, popupSlides: [...(theme.popupSlides || []), ""] })}
              >
                <Plus size={14} /> เพิ่มสไลด์ป๊อปอัป (1:1)
              </button>
            </div>
          </div>

          <label>
            <span>ข้อความหัวข้อใหญ่ (บรรทัดที่ 1 / 2)</span>
            <textarea rows={2} value={theme.heroTitle} onChange={(e) => setTheme({ ...theme, heroTitle: e.target.value })} maxLength={120} />
          </label>

          <label>
            <span>คำโปรยใต้หัวข้อหน้าแรก</span>
            <textarea rows={2} value={theme.heroSubtitle} onChange={(e) => setTheme({ ...theme, heroSubtitle: e.target.value })} maxLength={220} />
          </label>

          <label className="ba-mg-full">
            <span>ข้อความท้ายเว็บ (Footer)</span>
            <input value={theme.footerText} onChange={(e) => setTheme({ ...theme, footerText: e.target.value })} maxLength={160} />
          </label>

          <div className="ba-mg-actions ba-mg-full">
            <button type="button" className="admin-date-btn" onClick={() => { setTheme(defaultThemeConfig); setMenus(defaultStoreMenus); }}>
              <ShieldCheck size={14} /> คืนค่าธีมและเมนูเริ่มต้น
            </button>
            <button type="submit" className="game-settings-save" disabled={busy}>
              {busy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกธีมและเมนูเว็บ
            </button>
          </div>
        </form>
      </section>

      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>จัดการเมนูหน้าร้าน</h2>
            <p>เปิด/ปิดการแสดงผล เปลี่ยนชื่อเมนู หรือเพิ่มลิงก์เมนูใหม่บนแถบนำทางได้ทันที</p>
          </div>
          <Menu size={18} className="ba-blue-icon" />
        </div>

        <div className="ba-menu-manage-list">
          {menus.map((m, idx) => (
            <div className="ba-menu-manage-row" key={m.id}>
              <label className="ba-notif-toggle">
                <input
                  type="checkbox"
                  checked={m.visible}
                  onChange={(e) => setMenus((prev) => prev.map((item, i) => i === idx ? { ...item, visible: e.target.checked } : item))}
                />
                <span>แสดง</span>
              </label>
              <input
                value={m.label}
                onChange={(e) => setMenus((prev) => prev.map((item, i) => i === idx ? { ...item, label: e.target.value } : item))}
                placeholder="ชื่อเมนู"
                maxLength={40}
              />
              {m.id.startsWith("custom_") ? (
                <>
                  <input
                    value={m.customUrl || ""}
                    onChange={(e) => setMenus((prev) => prev.map((item, i) => i === idx ? { ...item, customUrl: e.target.value } : item))}
                    placeholder="ลิงก์ปลายทาง (เช่น https://...)"
                  />
                  <button type="button" className="icon-button" onClick={() => setMenus((prev) => prev.filter((_, i) => i !== idx))}>
                    <Trash2 size={14} />
                  </button>
                </>
              ) : (
                <span className="ba-menu-system-tag">เมนูหลักระบบ</span>
              )}
            </div>
          ))}
        </div>

        <div className="ba-menu-add-row">
          <input value={newMenuLabel} onChange={(e) => setNewMenuLabel(e.target.value)} placeholder="ชื่อเมนูใหม่ (เช่น กลุ่ม Discord ร้าน)" maxLength={40} />
          <input value={newMenuUrl} onChange={(e) => setNewMenuUrl(e.target.value)} placeholder="ลิงก์ปลายทาง https://... หรือ #catalog" />
          <button type="button" className="admin-date-btn" onClick={addCustomMenu}>
            <Plus size={14} /> เพิ่มเมนู
          </button>
        </div>
      </section>
    </div>
  );
}


export function UsersAndDiscountsPanel({
  members,
  onMembersUpdated,
  notify,
}: {
  members: AdminMember[];
  onMembersUpdated: (next: AdminMember[]) => void;
  notify: (msg: string, error?: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkPercent, setBulkPercent] = useState("10");
  const [bulkNote, setBulkNote] = useState("สิทธิ์ลดทั้งร้านเฉพาะบุคคล");
  const [bulkBusy, setBulkBusy] = useState(false);

  const [editing, setEditing] = useState<AdminMember | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [balanceMode, setBalanceMode] = useState<"none" | "add" | "deduct" | "set">("none");
  const [balanceAmount, setBalanceAmount] = useState("");
  const [balanceNote, setBalanceNote] = useState("ปรับยอดโดยผู้ดูแลร้าน");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [discountEnabled, setDiscountEnabled] = useState(false);
  const [discountNote, setDiscountNote] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [verifyPerk, setVerifyPerk] = useState<EmailVerifyPerk>({ enabled: false, rewardType: "wallet_credit", value: 10, note: "โบนัสยืนยันอีเมล" });
  const [perkSaving, setPerkSaving] = useState(false);

  useEffect(() => {
    void bluearcApi.admin.emailVerifyPerk().then((res) => {
      if (res?.perk) setVerifyPerk(res.perk);
    }).catch(() => undefined);
  }, []);

  const saveVerifyPerk = async () => {
    setPerkSaving(true);
    try {
      const res = await bluearcApi.admin.saveEmailVerifyPerk(verifyPerk);
      setVerifyPerk(res.perk);
      notify("บันทึกสิทธิ์รางวัลหลังยืนยันอีเมล OTP แล้ว");
    } catch (e) {
      notify(e instanceof Error ? e.message : "บันทึกสิทธิ์ยืนยันอีเมลไม่สำเร็จ", true);
    } finally {
      setPerkSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      (m.displayName || "").toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.userId.toLowerCase().includes(q),
    );
  }, [members, search]);

  const vipCount = useMemo(
    () => members.filter((m) => m.discountEnabled && (m.discountPercent ?? 0) > 0).length,
    [members],
  );

  const toggleSelect = (uid: string) => {
    setSelectedIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((m) => m.userId));
    }
  };

  const applyBulkDiscount = async (enabled: boolean) => {
    if (selectedIds.length === 0) {
      notify("กรุณาเลือกผู้ใช้อย่างน้อย 1 คนก่อน", true);
      return;
    }
    const pct = enabled ? Math.max(1, Math.min(90, Number(bulkPercent) || 0)) : 0;
    setBulkBusy(true);
    try {
      const res = await bluearcApi.admin.bulkDiscount({
        userIds: selectedIds,
        percent: pct,
        enabled,
        note: bulkNote.trim(),
      });
      onMembersUpdated(res.members);
      notify(enabled ? `ตั้งส่วนลดทั้งร้าน ${pct}% ให้ ${selectedIds.length} บัญชีแล้ว` : `ล้างส่วนลดพิเศษของ ${selectedIds.length} บัญชีแล้ว`);
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setBulkBusy(false);
    }
  };

  const openEditModal = (m: AdminMember) => {
    setEditing(m);
    setEditName(m.displayName || "");
    setEditEmail(m.email);
    setEditPassword("");
    setBalanceMode("none");
    setBalanceAmount("");
    setBalanceNote("ปรับยอดโดยผู้ดูแลร้าน");
    setDiscountPercent(String(m.discountPercent ?? 0));
    setDiscountEnabled(Boolean(m.discountEnabled && (m.discountPercent ?? 0) > 0));
    setDiscountNote(m.discountNote || "");
  };

  const saveUserChanges = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaveBusy(true);
    try {
      const pct = Math.max(0, Math.min(90, Number(discountPercent) || 0));
      const res = await bluearcApi.admin.updateMember(editing.userId, {
        displayName: editName.trim(),
        email: editEmail.trim(),
        ...(editPassword ? { newPassword: editPassword } : {}),
        balanceMode,
        balanceAmount: Number(balanceAmount) || 0,
        balanceNote: balanceNote.trim(),
        discountPercent: pct,
        discountEnabled: discountEnabled && pct > 0,
        discountNote: discountNote.trim(),
      });
      onMembersUpdated(res.members);
      setEditing(null);
      notify(`บันทึกข้อมูลผู้ใช้ ${editEmail.trim()} เรียบร้อยแล้ว`);
    } catch (cause) {
      notify(errMsg(cause), true);
    } finally {
      setSaveBusy(false);
    }
  };

  return (
    <div className="ba-extra-stack">
      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>รางวัลหลังยืนยันอีเมล (OTP ในหน้าโปรไฟล์)</h2>
            <p>ตอนสมัครสมาชิกจะไม่บังคับกรอก OTP แต่ถ้าลูกค้ากดยืนยันอีเมลในโปรไฟล์ จะได้รับสิทธิ์ที่คุณตั้งไว้ตรงนี้ทันที</p>
          </div>
          <Sparkles size={18} className="ba-blue-icon" />
        </div>
        <div className="ba-mg-form">
          <label className="ba-notif-toggle ba-mg-full">
            <input
              type="checkbox"
              checked={verifyPerk.enabled}
              onChange={(e) => setVerifyPerk({ ...verifyPerk, enabled: e.target.checked })}
            />
            <span>เปิดให้รางวัลเมื่อลูกค้ายืนยันอีเมลสำเร็จ</span>
          </label>
          <div className="ba-field-stack">
            <span>ประเภทรางวัล</span>
            <CustomSelect
              title="เลือกประเภทรางวัลยืนยันอีเมล"
              value={verifyPerk.rewardType}
              onChange={(val) => setVerifyPerk({ ...verifyPerk, rewardType: val as EmailVerifyPerk["rewardType"] })}
              options={[
                { value: "wallet_credit", label: "เครดิตเข้ากระเป๋าเงิน (บาท)" },
                { value: "free_spin", label: "สิทธิ์สุ่มมินิเกมฟรี (ครั้ง)" },
                { value: "discount_percent", label: "ส่วนลดทั้งร้านถาวร (%)" },
              ]}
            />
          </div>
          <label>
            <span>จำนวน / มูลค่า</span>
            <input
              type="number"
              min={1}
              max={verifyPerk.rewardType === "discount_percent" ? 90 : 10000}
              value={verifyPerk.value}
              onChange={(e) => setVerifyPerk({ ...verifyPerk, value: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="ba-mg-full">
            <span>หมายเหตุสิทธิ์ (ถ้ามี)</span>
            <input
              value={verifyPerk.note || ""}
              onChange={(e) => setVerifyPerk({ ...verifyPerk, note: e.target.value })}
              placeholder="เช่น สิทธิ์พิเศษสำหรับสมาชิกที่ยืนยันอีเมลแล้ว"
              maxLength={120}
            />
          </label>
          <div className="ba-mg-actions ba-mg-full">
            <button type="button" className="game-settings-save" onClick={() => void saveVerifyPerk()} disabled={perkSaving}>
              {perkSaving ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกรางวัลยืนยันอีเมล
            </button>
          </div>
        </div>
      </section>
      <div className="ba-finance-kpis">
        <div className="ba-kpi-mini">
          <span>สมาชิกทั้งหมด</span>
          <strong>{members.length} บัญชี</strong>
        </div>
        <div className="ba-kpi-mini">
          <span>บัญชีที่ได้ส่วนลดพิเศษ</span>
          <strong>{vipCount} บัญชี</strong>
        </div>
        <div className="ba-kpi-mini">
          <span>ยอดเงินรวมในกระเป๋าผู้ใช้</span>
          <strong>{money(members.reduce((sum, m) => sum + Number(m.balance || 0), 0))}</strong>
        </div>
      </div>

      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>ตั้งส่วนลดพิเศษทั้งร้านสำหรับบุคคล / หลายคน</h2>
            <p>ติ๊กเลือก 1 คนหรือหลายคนจากรายการด้านล่าง แล้วกำหนดเปอร์เซ็นต์ลดทั้งร้านให้บัญชีนั้นได้ทันที</p>
          </div>
          <Percent size={18} className="ba-blue-icon" />
        </div>

        <div className="ba-bulk-discount-bar">
          <label>
            <span>ลดทั้งร้าน (%)</span>
            <div className="ba-suffix-input">
              <input
                type="number"
                min={1}
                max={90}
                step="1"
                value={bulkPercent}
                onChange={(e) => setBulkPercent(e.target.value)}
              />
              <span>%</span>
            </div>
          </label>
          <label className="ba-bulk-note">
            <span>หมายเหตุสิทธิ์พิเศษ</span>
            <input
              value={bulkNote}
              onChange={(e) => setBulkNote(e.target.value)}
              placeholder="เช่น ลูกค้า VIP ลดทั้งร้าน"
              maxLength={100}
            />
          </label>
          <div className="ba-bulk-actions">
            <button type="button" className="game-settings-save" disabled={bulkBusy} onClick={() => void applyBulkDiscount(true)}>
              {bulkBusy ? <LoaderCircle size={14} className="ba-spin" /> : <UserCheck size={14} />}
              ตั้งส่วนลดให้คนที่เลือก ({selectedIds.length})
            </button>
            <button type="button" className="admin-date-btn" disabled={bulkBusy || selectedIds.length === 0} onClick={() => void applyBulkDiscount(false)}>
              ล้างส่วนลดคนที่เลือก
            </button>
          </div>
        </div>
      </section>

      <section className="admin-card">
        <div className="admin-card-heading">
          <div>
            <h2>จัดการผู้ใช้ โปรไฟล์ รหัสผ่าน และยอดเงิน</h2>
            <p>แก้ไขชื่อ อีเมล ตั้งรหัสผ่านใหม่ ปรับยอดเงิน และตั้งส่วนลดส่วนตัวได้รายบุคคล</p>
          </div>
          <Users size={18} className="ba-blue-icon" />
        </div>

        <div className="ba-user-toolbar">
          <input
            className="ba-user-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ หรือ อีเมลผู้ใช้..."
          />
          <button type="button" className="admin-date-btn" onClick={toggleSelectAll}>
            {selectedIds.length === filtered.length && filtered.length > 0 ? "ยกเลิกเลือกทั้งหมด" : "เลือกทั้งหมดที่แสดง"}
          </button>
        </div>

        {filtered.length === 0 ? (
          <p className="ba-help-copy">ไม่พบรายชื่อผู้ใช้ที่ตรงกับคำค้นหา</p>
        ) : (
          <div className="ba-user-cards-list">
            {filtered.map((m) => {
              const hasVip = Boolean(m.discountEnabled && (m.discountPercent ?? 0) > 0);
              const isSelected = selectedIds.includes(m.userId);
              return (
                <div key={m.userId} className={isSelected ? "ba-user-card-row is-selected" : "ba-user-card-row"}>
                  <label className="ba-user-check-col">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(m.userId)}
                    />
                  </label>
                  <div className="ba-user-cell">
                    <b>{m.displayName || "ยังไม่ตั้งชื่อ"}</b>
                    <small>{m.email}</small>
                    <div className="ba-user-badges">
                      <span className="ba-user-bal-pill">{money(m.balance)}</span>
                      {hasVip && <span className="ba-state-chip success">ลดทั้งร้าน {m.discountPercent}%</span>}
                    </div>
                  </div>
                  <button type="button" className="admin-date-btn ba-user-manage-btn" onClick={() => openEditModal(m)}>
                    <KeyRound size={13} /> จัดการ
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {editing && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setEditing(null)}>
          <div className="modal-card ba-user-edit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>แก้ไขข้อมูลผู้ใช้</h3>
              <button type="button" className="icon-button" onClick={() => setEditing(null)} aria-label="ปิด">
                <X size={18} />
              </button>
            </div>
            <form className="ba-code-form" onSubmit={(e) => void saveUserChanges(e)}>
              <label>
                <span>ชื่อแสดงผล</span>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={80} placeholder="ชื่อลูกค้า" />
              </label>

              <label>
                <span>อีเมลบัญชี</span>
                <input type="email" required value={editEmail} onChange={(e) => setEditEmail(e.target.value)} maxLength={254} />
              </label>

              <label className="ba-mg-full">
                <span>ตั้งรหัสผ่านใหม่ (เว้นว่างไว้ถ้าไม่ต้องการเปลี่ยน)</span>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  minLength={6}
                />
              </label>

              <label>
                <span>จัดการยอดเงิน (ปัจจุบัน {money(editing.balance)})</span>
                <select value={balanceMode} onChange={(e) => setBalanceMode(e.target.value as "none" | "add" | "deduct" | "set")}>
                  <option value="none">ไม่เปลี่ยนแปลงยอดเงิน</option>
                  <option value="add">เพิ่มเงินเข้ากระเป๋า (+)</option>
                  <option value="deduct">หักเงินออกจากกระเป๋า (-)</option>
                  <option value="set">ตั้งยอดเงินใหม่เป็น (=)</option>
                </select>
              </label>

              <label>
                <span>จำนวนเงิน (บาท)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={balanceMode === "none"}
                  value={balanceAmount}
                  onChange={(e) => setBalanceAmount(e.target.value)}
                  placeholder="0.00"
                />
              </label>

              {balanceMode !== "none" && (
                <label className="ba-mg-full">
                  <span>หมายเหตุการปรับยอดเงิน</span>
                  <input value={balanceNote} onChange={(e) => setBalanceNote(e.target.value)} maxLength={120} />
                </label>
              )}

              <label>
                <span>ส่วนลดพิเศษทั้งร้านเฉพาะคนนี้ (%)</span>
                <input
                  type="number"
                  min={0}
                  max={90}
                  step="1"
                  value={discountPercent}
                  onChange={(e) => {
                    setDiscountPercent(e.target.value);
                    if (Number(e.target.value) > 0) setDiscountEnabled(true);
                  }}
                />
              </label>

              <label className="ba-vip-check-wrap">
                <span>เปิดใช้งานส่วนลดพิเศษ</span>
                <label className="ba-notif-toggle">
                  <input type="checkbox" checked={discountEnabled} onChange={(e) => setDiscountEnabled(e.target.checked)} />
                  <span>เปิดให้บัญชีนี้ใช้ส่วนลดทั้งร้าน</span>
                </label>
              </label>

              <label className="ba-mg-full">
                <span>หมายเหตุส่วนลดส่วนตัว</span>
                <input value={discountNote} onChange={(e) => setDiscountNote(e.target.value)} placeholder="เช่น ลูกค้าประจำ ลดทั้งร้าน 10%" maxLength={120} />
              </label>

              <div className="ba-mg-actions ba-mg-full">
                <button type="button" className="admin-date-btn" onClick={() => setEditing(null)}>ยกเลิก</button>
                <button type="submit" className="game-settings-save" disabled={saveBusy}>
                  {saveBusy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกการเปลี่ยนแปลง
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
