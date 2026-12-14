import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link } from "wouter";
import {
  ArrowLeftRight,
  BadgePercent,
  Check,
  ChevronRight,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  Send,
  Monitor,
  Moon,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Sun,
  Ticket,
  User,
  UserCheck,
  Wallet,
  Copy,
  Crown,
  Gift,
  X,
} from "lucide-react";
import { bluearcApi, type BlueArcUser, type EmailVerifyPerk, type PersonalDiscount, type ReferralMeView, type UserVipStatus } from "@/lib/bluearc-api";
import { getPasswordStrength } from "@/lib/password-strength";

interface SavedAccountItem {
  email: string;
  displayName?: string | null;
  lastUsedAt: string;
}

const SAVED_ACCOUNTS_KEY = "bluearc_saved_accounts_v1";

function readSavedAccounts(): SavedAccountItem[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is SavedAccountItem => Boolean(x && typeof x.email === "string")) : [];
  } catch {
    return [];
  }
}

function saveAccountToHistory(user: BlueArcUser) {
  try {
    const current = readSavedAccounts().filter((a) => a.email.toLowerCase() !== user.email.toLowerCase());
    const next: SavedAccountItem[] = [
      { email: user.email, displayName: user.displayName, lastUsedAt: new Date().toISOString() },
      ...current,
    ].slice(0, 6);
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    undefined;
  }
}

function RankEmblem({ icon, size = 24 }: { icon: string; size?: number }) {
  if (icon && (icon.startsWith("/") || icon.startsWith("http"))) {
    return <img src={icon} alt="" style={{ width: size, height: size, objectFit: "contain", display: "block", flexShrink: 0 }} />;
  }
  return <span style={{ fontSize: Math.max(13, size * 0.72), lineHeight: 1 }}>{icon || "⭐"}</span>;
}

function money(value: number) {
  return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

interface UserAccountMenuProps {
  user: BlueArcUser;
  isAdmin: boolean;
  walletBalance: number | null;
  freeSpins: number;
  personalDiscount: PersonalDiscount | null;
  vipStatus?: UserVipStatus | null;
  onReferralApplied?: () => void;
  emailVerified?: boolean;
  emailVerifyPerk?: EmailVerifyPerk | null;
  onEmailVerified?: () => void;
  surfacePref: "light" | "dark" | "system";
  isDark?: boolean;
  onChangeSurfacePref: (next: "light" | "dark" | "system") => void;
  onUserUpdated: (nextUser: BlueArcUser) => void;
  onAccountSwitched: () => void;
  onNavigateWallet: () => void;
  onNavigateOrders: () => void;
  onNavigateMiniGames: () => void;
  onSignOut: () => Promise<void>;
  notify: (message: string) => void;
}

export function UserAccountMenu({
  user,
  isAdmin,
  walletBalance,
  freeSpins,
  personalDiscount,
  vipStatus = null,
  onReferralApplied,
  emailVerified = false,
  emailVerifyPerk = null,
  onEmailVerified,
  surfacePref,
  isDark = false,
  onChangeSurfacePref,
  onUserUpdated,
  onAccountSwitched,
  onNavigateWallet,
  onNavigateOrders,
  onNavigateMiniGames,
  onSignOut,
  notify,
}: UserAccountMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<"settings" | "perks" | "switch" | null>(null);
  const [settingsTab, setSettingsTab] = useState<"profile" | "password">("profile");

  const [displayName, setDisplayName] = useState(user.displayName || "");
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [referralData, setReferralData] = useState<ReferralMeView | null>(null);
  const [refCodeInput, setRefCodeInput] = useState("");
  const [refBusy, setRefBusy] = useState(false);

  useEffect(() => {
    if (activeModal !== "perks") return;
    let cancelled = false;
    bluearcApi.getReferralMe().then((res) => {
      if (!cancelled) setReferralData(res);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [activeModal]);

  const handleApplyReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refCodeInput.trim()) return;
    setRefBusy(true);
    try {
      const res = await bluearcApi.applyReferralCode(refCodeInput.trim());
      notify(`ใช้โค้ดแนะนำเพื่อนสำเร็จ! รับโบนัส ฿${res.welcomeBonus}`);
      setRefCodeInput("");
      const updated = await bluearcApi.getReferralMe();
      setReferralData(updated);
      onReferralApplied?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "ใช้โค้ดแนะนำเพื่อนไม่สำเร็จ");
    } finally {
      setRefBusy(false);
    }
  };
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpVerifyBusy, setOtpVerifyBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpPreviewCode, setOtpPreviewCode] = useState("");
  const [otpPreviewHtml, setOtpPreviewHtml] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [savedAccounts, setSavedAccounts] = useState<SavedAccountItem[]>(() => readSavedAccounts());
  const [switchEmail, setSwitchEmail] = useState("");
  const [switchPassword, setSwitchPassword] = useState("");
  const [switchBusy, setSwitchBusy] = useState(false);
  const [switchError, setSwitchError] = useState("");

  useEffect(() => {
    saveAccountToHistory(user);
    setSavedAccounts(readSavedAccounts());
    setDisplayName(user.displayName || "");
    setEmail(user.email);
  }, [user]);

  const strength = useMemo(() => {
    const s = getPasswordStrength(newPassword);
    const color = s.score < 30 ? "#ef4444" : s.score < 50 ? "#f59e0b" : s.score < 75 ? "#0ea5e9" : "#10b981";
    return { ...s, color };
  }, [newPassword]);

  const hasAdminAccess = isAdmin || user.email.trim().toLowerCase() === "kapomtong121@gmail.com";
  const shortName = user.displayName?.trim() || user.email.split("@")[0] || "สมาชิก";
  const initial = shortName.slice(0, 1).toUpperCase();

  const openModal = (modal: "settings" | "perks" | "switch", tab: "profile" | "password" = "profile") => {
    setMenuOpen(false);
    setSaveError("");
    setSwitchError("");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setOtpError("");
    setOtpMessage("");
    setSettingsTab(tab);
    setActiveModal(modal);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError("");
    if (settingsTab === "password") {
      if (!currentPassword) {
        setSaveError("กรุณากรอกรหัสผ่านเดิมเพื่อยืนยันตัวตน");
        return;
      }
      if (newPassword.length < 6) {
        setSaveError("รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร");
        return;
      }
      if (newPassword !== confirmPassword) {
        setSaveError("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
        return;
      }
    }
    setSaveBusy(true);
    try {
      const payload = settingsTab === "profile"
        ? { displayName: displayName.trim(), email: email.trim() }
        : { currentPassword, newPassword };
      const res = await bluearcApi.updateProfile(payload);
      onUserUpdated(res.user);
      setActiveModal(null);
      notify(settingsTab === "profile" ? "อัปเดตโปรไฟล์และอีเมลเรียบร้อยแล้ว" : "เปลี่ยนรหัสผ่านใหม่เรียบร้อยแล้ว");
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "ไม่สามารถบันทึกข้อมูลได้");
    } finally {
      setSaveBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setOtpBusy(true);
    setOtpError("");
    setOtpMessage("");
    try {
      const res = await bluearcApi.sendEmailOtp();
      setOtpMessage(res.message);
      setOtpPreviewCode(res.previewOtp || "");
      setOtpPreviewHtml(res.previewHtml || "");
      notify(res.sent ? "ส่งรหัส OTP ไปยัง Gmail ของคุณแล้ว" : "สร้างรหัส OTP เรียบร้อย");
    } catch (cause) {
      setOtpError(cause instanceof Error ? cause.message : "ส่งรหัส OTP ไม่สำเร็จ");
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpInput.trim())) {
      setOtpError("กรุณากรอกรหัส OTP 6 หลัก");
      return;
    }
    setOtpVerifyBusy(true);
    setOtpError("");
    try {
      const res = await bluearcApi.verifyEmailOtp(otpInput.trim());
      setOtpInput("");
      setOtpPreviewCode("");
      setOtpPreviewHtml("");
      setOtpMessage(res.grantedSummary ? `ยืนยันอีเมลสำเร็จ! ${res.grantedSummary}` : "ยืนยันอีเมลเรียบร้อยแล้ว");
      notify(res.grantedSummary ? `ยืนยันอีเมลสำเร็จ · ${res.grantedSummary}` : "ยืนยันอีเมลเรียบร้อยแล้ว");
      onEmailVerified?.();
    } catch (cause) {
      setOtpError(cause instanceof Error ? cause.message : "รหัส OTP ไม่ถูกต้อง");
    } finally {
      setOtpVerifyBusy(false);
    }
  };

  const handleSwitchLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!switchEmail.trim() || !switchPassword) {
      setSwitchError("กรุณากรอกอีเมลและรหัสผ่านให้ครบ");
      return;
    }
    setSwitchBusy(true);
    setSwitchError("");
    try {
      const res = await bluearcApi.signIn(switchEmail.trim(), switchPassword);
      onUserUpdated(res.user);
      onAccountSwitched();
      setActiveModal(null);
      setSwitchPassword("");
      notify(`สลับมาใช้บัญชี ${res.user.displayName || res.user.email} แล้ว`);
    } catch (cause) {
      setSwitchError(cause instanceof Error ? cause.message : "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setSwitchBusy(false);
    }
  };

  const removeSavedAccount = (targetEmail: string) => {
    const next = savedAccounts.filter((a) => a.email.toLowerCase() !== targetEmail.toLowerCase());
    setSavedAccounts(next);
    try {
      window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
    } catch {
      undefined;
    }
  };

  const portalOverlays = (
    <>
      {menuOpen && (
        <div className="rex-popover-backdrop" onClick={() => setMenuOpen(false)}>
          <div className="rex-profile-card" role="menu" onClick={(e) => e.stopPropagation()}>
            <div className="rex-user-box">
              <div className="rex-avatar-circle">{initial}</div>
              <div className="rex-user-meta">
                <strong>{shortName}</strong>
                <small>{user.email}</small>
              </div>
              {hasAdminAccess && <span className="rex-admin-tag">ADMIN</span>}
            </div>

            <button
              type="button"
              className="rex-wallet-card"
              onClick={() => { setMenuOpen(false); onNavigateWallet(); }}
            >
              <span className="rex-card-icon purple"><Wallet size={18} /></span>
              <span className="rex-card-copy">
                <small>กระเป๋าเงิน &amp; สุ่มฟรี</small>
                <strong className="rex-wallet-inline">
                  <span>{walletBalance === null ? "…" : money(walletBalance)}</span>
                  <span className="rex-spins-chip">🎲 สุ่มฟรี {freeSpins}</span>
                  {personalDiscount && personalDiscount.percent > 0 ? (
                    <span className="rex-disc-chip">-{personalDiscount.percent}%</span>
                  ) : null}
                </strong>
              </span>
              <ChevronRight size={16} className="rex-card-arrow" />
            </button>

            {vipStatus?.enabled ? (
              <button
                type="button"
                className="rex-vip-rank-widget"
                style={{ ["--vip-color" as string]: vipStatus.currentTier?.badgeColor || "#0ea5e9" }}
                onClick={() => openModal("perks")}
              >
                <div className="rex-vip-widget-top">
                  <div className="rex-vip-widget-left">
                    <span className="rex-vip-emblem-box">
                      <RankEmblem icon={vipStatus.currentTier?.icon || "/ranks/rank-bronze.png"} size={30} />
                    </span>
                    <div>
                      <small>ระดับสมาชิก VIP</small>
                      <strong>{vipStatus.currentTier ? vipStatus.currentTier.name : "สมาชิกเริ่มต้น"}</strong>
                    </div>
                  </div>
                  <ChevronRight size={15} className="rex-card-arrow" />
                </div>
                <div className="vip-progress-track">
                  <div className="vip-progress-fill" style={{ width: `${vipStatus.progressPercent}%` }} />
                </div>
                <div className="rex-vip-widget-foot">
                  {vipStatus.nextTier ? (
                    <span>
                      เติม/ซื้ออีก <b>{money(Math.max(0, vipStatus.nextTier.minSpend - vipStatus.totalSpent))}</b> ขึ้นเป็น <b>{vipStatus.nextTier.name}</b>
                    </span>
                  ) : (
                    <span>ระดับสูงสุดแล้ว · ลด {vipStatus.currentTier?.discountPercent || 0}% ทุกออเดอร์</span>
                  )}
                </div>
              </button>
            ) : (
              <button
                type="button"
                className="rex-perk-card"
                onClick={() => openModal("perks")}
              >
                <span className="rex-card-icon green"><Sparkles size={18} /></span>
                <span className="rex-card-copy">
                  <small>พอยต์ &amp; สิทธิ์พิเศษ</small>
                  <strong>ดูสิทธิ์ส่วนลด &amp; ชวนเพื่อน</strong>
                </span>
                <ChevronRight size={16} className="rex-card-arrow" />
              </button>
            )}

            <div className="rex-menu-list">
              <button type="button" className="rex-menu-item" onClick={() => openModal("settings", "profile")}>
                <User size={16} />
                <span>โปรไฟล์ & ตั้งค่าบัญชี</span>
                <ChevronRight size={15} className="rex-item-arrow" />
              </button>
              <button type="button" className="rex-menu-item" onClick={() => openModal("settings", "password")}>
                <KeyRound size={16} />
                <span>เปลี่ยนรหัสผ่าน</span>
                <ChevronRight size={15} className="rex-item-arrow" />
              </button>
              <button type="button" className="rex-menu-item" onClick={() => { setMenuOpen(false); onNavigateWallet(); }}>
                <Ticket size={16} />
                <span>เติมเงิน / ใส่โค้ดรางวัล</span>
                <ChevronRight size={15} className="rex-item-arrow" />
              </button>
              <button type="button" className="rex-menu-item" onClick={() => { setMenuOpen(false); onNavigateOrders(); }}>
                <PackageCheck size={16} />
                <span>ประวัติคำสั่งซื้อ</span>
                <ChevronRight size={15} className="rex-item-arrow" />
              </button>
              <button type="button" className="rex-menu-item" onClick={() => openModal("switch")}>
                <ArrowLeftRight size={16} />
                <span>สลับบัญชี</span>
                <ChevronRight size={15} className="rex-item-arrow" />
              </button>
              {hasAdminAccess && (
                <Link href="/admin" className="rex-menu-item is-admin" onClick={() => setMenuOpen(false)}>
                  <ShieldCheck size={16} />
                  <span>เข้าหน้าจัดการร้าน (แอดมิน)</span>
                  <ChevronRight size={15} className="rex-item-arrow" />
                </Link>
              )}
            </div>

            <div className="rex-theme-segment" role="group" aria-label="โหมดสีเว็บ">
              <button
                type="button"
                className={surfacePref === "light" ? "is-active" : ""}
                onClick={() => onChangeSurfacePref("light")}
                title="โหมดสว่าง"
              >
                <Sun size={15} />
              </button>
              <button
                type="button"
                className={surfacePref === "dark" ? "is-active" : ""}
                onClick={() => onChangeSurfacePref("dark")}
                title="โหมดมืด"
              >
                <Moon size={15} />
              </button>
              <button
                type="button"
                className={surfacePref === "system" ? "is-active" : ""}
                onClick={() => onChangeSurfacePref("system")}
                title="ตามระบบ"
              >
                <Monitor size={15} />
              </button>
            </div>

            <button
              type="button"
              className="rex-logout-btn"
              onClick={() => { setMenuOpen(false); void onSignOut(); }}
            >
              <LogOut size={16} />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>
      )}

      {activeModal === "perks" && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setActiveModal(null)}>
          <div className={`modal-card user-modal-card ${isDark ? "is-dark" : ""}`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>พอยต์และสิทธิ์พิเศษของคุณ</h3>
              <button type="button" className="icon-button" onClick={() => setActiveModal(null)} aria-label="ปิด">
                <X size={18} />
              </button>
            </div>
            <div className="user-perks-list">
              {vipStatus?.enabled && (
                <div
                  className="vip-rank-card"
                  style={{ ["--vip-color" as string]: vipStatus.currentTier?.badgeColor || "#0ea5e9" }}
                >
                  <div className="vip-rank-top">
                    <div className="vip-rank-badge">
                      <span className="vip-rank-icon"><RankEmblem icon={vipStatus.currentTier?.icon || "/ranks/rank-bronze.png"} size={32} /></span>
                      <div>
                        <div className="vip-rank-label">ระดับสมาชิกปัจจุบัน</div>
                        <div className="vip-rank-name">{vipStatus.currentTier ? vipStatus.currentTier.name : "สมาชิกทั่วไป"}</div>
                      </div>
                    </div>
                    <div className="vip-rank-spend">
                      <span>ยอดซื้อสะสม</span>
                      <b>{money(vipStatus.totalSpent)}</b>
                    </div>
                  </div>
                  <div className="vip-progress-track">
                    <div className="vip-progress-fill" style={{ width: `${vipStatus.progressPercent}%` }} />
                  </div>
                  <div className="vip-rank-foot">
                    {vipStatus.nextTier ? (
                      <span>
                        อีก <b>{money(Math.max(0, vipStatus.nextTier.minSpend - vipStatus.totalSpent))}</b> เพื่อขึ้นเป็น <b>{vipStatus.nextTier.icon} {vipStatus.nextTier.name}</b> (ลด {vipStatus.nextTier.discountPercent}%)
                      </span>
                    ) : (
                      <span><Crown size={13} className="inline" /> คุณอยู่ระดับสูงสุดแล้ว! รับส่วนลด {vipStatus.currentTier?.discountPercent || 0}% ทุกออเดอร์</span>
                    )}
                  </div>
                </div>
              )}

              {referralData?.config?.enabled && (
                <div className="ref-hub-card">
                  <div className="ref-hub-head">
                    <div className="flex items-center gap-2">
                      <Gift size={18} className="text-emerald-500" />
                      <strong>ชวนเพื่อนรับค่าคอมฯ {referralData.config.commissionPercent}%</strong>
                    </div>
                    <span className="ref-hub-stat">ชวนแล้ว {referralData.invitedCount} คน · ได้ ฿{referralData.totalEarned.toLocaleString("th-TH")}</span>
                  </div>
                  <p className="ref-hub-note">{referralData.config.note}</p>
                  <div className="ref-code-row">
                    <span className="ref-code-pill">{referralData.myCode}</span>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(referralData.myCode);
                        notify(`คัดลอกโค้ดแนะนำเพื่อน ${referralData.myCode} แล้ว`);
                      }}
                    >
                      <Copy size={13} /> คัดลอกโค้ด
                    </button>
                  </div>
                  {!referralData.referredBy ? (
                    <form className="ref-apply-row" onSubmit={(e) => void handleApplyReferral(e)}>
                      <input
                        value={refCodeInput}
                        onChange={(e) => setRefCodeInput(e.target.value.toUpperCase())}
                        placeholder={`กรอกโค้ดเพื่อนรับโบนัส ฿${referralData.config.welcomeBonus}`}
                      />
                      <button type="submit" className="primary-button" disabled={refBusy || !refCodeInput.trim()}>
                        {refBusy ? "กำลังตรวจสอบ..." : "รับโบนัส"}
                      </button>
                    </form>
                  ) : (
                    <div className="ref-applied-tag"><Check size={13} /> บัญชีนี้ใช้โค้ดแนะนำเพื่อนเรียบร้อยแล้ว</div>
                  )}
                </div>
              )}

              <div className={`user-perk-box ${personalDiscount && personalDiscount.percent > 0 ? "is-active" : ""}`}>
                <div className="user-perk-icon"><BadgePercent size={20} /></div>
                <div>
                  <strong>ส่วนลดพิเศษทั้งร้าน</strong>
                  {personalDiscount && personalDiscount.percent > 0 ? (
                    <p>คุณได้รับสิทธิ์ <b>ลดทั้งร้าน {personalDiscount.percent}%</b> ทุกคำสั่งซื้อ (คืนเงินส่วนลดเข้ากระเป๋าอัตโนมัติ){personalDiscount.note ? ` · ${personalDiscount.note}` : ""}</p>
                  ) : (
                    <p>ยังไม่มีส่วนลดเฉพาะบุคคลในขณะนี้ (สามารถใช้โค้ดส่วนลดในหน้าชำระเงินได้ตามปกติ)</p>
                  )}
                </div>
              </div>

              <div className={`user-perk-box ${freeSpins > 0 ? "is-active" : ""}`}>
                <div className="user-perk-icon"><Sparkles size={20} /></div>
                <div>
                  <strong>พอยต์สุ่มมินิเกมฟรี</strong>
                  <p>คงเหลือ <b>{freeSpins} ครั้ง</b> · ใช้สุ่มในหมวดมินิเกมได้ฟรีทันทีโดยไม่หักเงินในกระเป๋า</p>
                </div>
              </div>

              <div className={`user-perk-box ${emailVerified ? "is-active" : ""}`}>
                <div className="user-perk-icon">{emailVerified ? <MailCheck size={20} /> : <UserCheck size={20} />}</div>
                <div style={{ width: "100%" }}>
                  <strong>{emailVerified ? "ยืนยันอีเมลแล้ว" : "ยืนยันอีเมลรับสิทธิ์พิเศษ (OTP)"}</strong>
                  {emailVerified ? (
                    <p>บัญชี <b>{user.email}</b> ยืนยันอีเมลเรียบร้อยแล้ว · พร้อมสะสมสิทธิ์และรับสินค้าอัตโนมัติ</p>
                  ) : (
                    <>
                      <p>
                        บัญชี <b>{user.email}</b> ยังไม่ได้ยืนยันอีเมล
                        {emailVerifyPerk?.enabled && emailVerifyPerk.summary ? ` · ยืนยันตอนนี้: ${emailVerifyPerk.summary}` : ""}
                      </p>
                      <div className="user-otp-box">
                        <div className="user-otp-actions">
                          <button type="button" className="outline-button" onClick={() => void handleSendOtp()} disabled={otpBusy}>
                            {otpBusy ? <Loader2 size={14} className="spin-icon" /> : <Send size={14} />} ส่งรหัส OTP ไปที่ Gmail
                          </button>
                        </div>
                        {otpMessage && <p className="user-otp-info">{otpMessage}</p>}
                        {otpPreviewCode && (
                          <div className="user-otp-preview">
                            <span>รหัส OTP ทดสอบ: <b>{otpPreviewCode}</b></span>
                            {otpPreviewHtml && (
                              <details>
                                <summary>ดูตัวอย่างหน้าตาอีเมลใน Gmail</summary>
                                <iframe title="Gmail OTP Preview" srcDoc={otpPreviewHtml} className="user-otp-iframe" />
                              </details>
                            )}
                          </div>
                        )}
                        <form className="user-otp-verify-row" onSubmit={(e) => void handleVerifyOtp(e)}>
                          <input
                            inputMode="numeric"
                            maxLength={6}
                            value={otpInput}
                            onChange={(e) => setOtpInput(e.target.value.replace(/\D+/g, ""))}
                            placeholder="กรอกรหัส OTP 6 หลัก"
                          />
                          <button type="submit" className="primary-button" disabled={otpVerifyBusy || otpInput.length < 6}>
                            {otpVerifyBusy ? <Loader2 size={14} className="spin-icon" /> : <Check size={14} />} ยืนยัน OTP
                          </button>
                        </form>
                        {otpError && <p className="user-form-error" role="alert">{otpError}</p>}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="user-modal-actions">
              <button type="button" className="outline-button" onClick={() => { setActiveModal(null); onNavigateMiniGames(); }}>
                ไปหน้ามินิเกม
              </button>
              <button type="button" className="primary-button" onClick={() => { setActiveModal(null); onNavigateWallet(); }}>
                ใส่โค้ดเพิ่มสิทธิ์
              </button>
            </div>
          </div>
        </div>
      )}

      {activeModal === "settings" && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setActiveModal(null)}>
          <div className={`modal-card user-modal-card ${isDark ? "is-dark" : ""}`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>ตั้งค่าบัญชีผู้ใช้</h3>
              <button type="button" className="icon-button" onClick={() => setActiveModal(null)} aria-label="ปิด">
                <X size={18} />
              </button>
            </div>

            <div className="user-modal-tabs">
              <button type="button" className={settingsTab === "profile" ? "is-active" : ""} onClick={() => { setSettingsTab("profile"); setSaveError(""); }}>
                โปรไฟล์ & อีเมล
              </button>
              <button type="button" className={settingsTab === "password" ? "is-active" : ""} onClick={() => { setSettingsTab("password"); setSaveError(""); }}>
                เปลี่ยนรหัสผ่าน
              </button>
            </div>

            <form className="user-settings-form" onSubmit={(e) => void handleSaveProfile(e)}>
              {settingsTab === "profile" ? (
                <>
                  <label>
                    <span>ชื่อที่แสดงในร้าน</span>
                    <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="ชื่อเล่นหรือชื่อของคุณ" maxLength={80} />
                  </label>
                  <label>
                    <span>อีเมลบัญชี</span>
                    <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    <span>รหัสผ่านเดิม (ยืนยันตัวตน)</span>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="กรอกรหัสผ่านปัจจุบันของคุณ"
                    />
                  </label>
                  <label>
                    <span>รหัสผ่านใหม่</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="อย่างน้อย 6 ตัวอักษร"
                    />
                  </label>
                  {newPassword && (
                    <div className="user-strength-box">
                      <div className="user-strength-head">
                        <span>ความปลอดภัยรหัสผ่าน</span>
                        <b>{strength.score}% ({strength.label})</b>
                      </div>
                      <div className="user-strength-track">
                        <div className="user-strength-fill" style={{ width: `${strength.score}%`, background: strength.color }} />
                      </div>
                    </div>
                  )}
                  <label>
                    <span>ยืนยันรหัสผ่านใหม่อีกครั้ง</span>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
                    />
                  </label>
                </>
              )}

              {saveError && <p className="user-form-error" role="alert">{saveError}</p>}

              <div className="user-modal-actions">
                <button type="button" className="outline-button" onClick={() => setActiveModal(null)}>ยกเลิก</button>
                <button type="submit" className="primary-button" disabled={saveBusy}>
                  {saveBusy ? <Loader2 size={15} className="spin-icon" /> : <Check size={15} />} บันทึกการตั้งค่า
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal === "switch" && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setActiveModal(null)}>
          <div className={`modal-card user-modal-card ${isDark ? "is-dark" : ""}`} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>สลับบัญชีผู้ใช้</h3>
              <button type="button" className="icon-button" onClick={() => setActiveModal(null)} aria-label="ปิด">
                <X size={18} />
              </button>
            </div>

            {savedAccounts.length > 0 && (
              <div className="user-saved-list">
                <span className="user-saved-title">บัญชีที่เคยเข้าสู่ระบบบนเครื่องนี้</span>
                {savedAccounts.map((acc) => {
                  const isCurrent = acc.email.toLowerCase() === user.email.toLowerCase();
                  return (
                    <div key={acc.email} className={`user-saved-row ${isCurrent ? "is-current" : ""}`}>
                      <button
                        type="button"
                        className="user-saved-pick"
                        disabled={isCurrent}
                        onClick={() => { setSwitchEmail(acc.email); setSwitchPassword(""); setSwitchError(""); }}
                      >
                        <span className="user-avatar-dot">{(acc.displayName || acc.email).slice(0, 1).toUpperCase()}</span>
                        <span>
                          <b>{acc.displayName || acc.email.split("@")[0]}</b>
                          <small>{acc.email}</small>
                        </span>
                        {isCurrent && <em className="user-current-pill">ใช้งานอยู่</em>}
                      </button>
                      {!isCurrent && (
                        <button type="button" className="icon-button" onClick={() => removeSavedAccount(acc.email)} aria-label="ลบประวัติบัญชี">
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <form className="user-settings-form" onSubmit={(e) => void handleSwitchLogin(e)}>
              <label>
                <span>อีเมลบัญชีที่ต้องการสลับไปใช้</span>
                <input
                  type="email"
                  required
                  value={switchEmail}
                  onChange={(e) => setSwitchEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </label>
              <label>
                <span>รหัสผ่านของบัญชีนั้น</span>
                <input
                  type="password"
                  required
                  value={switchPassword}
                  onChange={(e) => setSwitchPassword(e.target.value)}
                  placeholder="กรอกรหัสผ่านเพื่อสลับบัญชีทันที"
                />
              </label>
              {switchError && <p className="user-form-error" role="alert">{switchError}</p>}
              <div className="user-modal-actions">
                <button type="button" className="outline-button" onClick={() => setActiveModal(null)}>ปิด</button>
                <button type="submit" className="primary-button" disabled={switchBusy}>
                  {switchBusy ? <Loader2 size={15} className="spin-icon" /> : <ArrowLeftRight size={15} />} สลับบัญชีเลย
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="user-account-wrap">
      <button
        type="button"
        className="rex-avatar-trigger"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-label="เปิดเมนูบัญชีผู้ใช้"
      >
        <span className="rex-trigger-circle">{initial}</span>
        {vipStatus?.enabled && vipStatus.currentTier ? (
          <span className="user-vip-mini" style={{ background: vipStatus.currentTier.badgeColor }}>
            <RankEmblem icon={vipStatus.currentTier.icon} size={15} /> {vipStatus.currentTier.name}
          </span>
        ) : personalDiscount && personalDiscount.percent > 0 ? (
          <span className="user-vip-mini">-{personalDiscount.percent}%</span>
        ) : null}
      </button>

      {typeof document !== "undefined" ? createPortal(portalOverlays, document.body) : null}
    </div>
  );
}
