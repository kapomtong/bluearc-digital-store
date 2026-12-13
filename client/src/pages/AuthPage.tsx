import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  Wallet,
  X,
} from "lucide-react";
import { bluearcApi } from "@/lib/bluearc-api";
import { getPasswordStrength, passwordConfirmationIssue } from "@/lib/password-strength";

type AuthMode = "login" | "signup";

export default function AuthPage({ initialMode = "login" }: { initialMode?: AuthMode }) {
  const [location, setLocation] = useLocation();
  const mode: AuthMode = location === "/register" || location === "/signup" ? "signup" : initialMode;

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmationNotice, setConfirmationNotice] = useState("");

  useEffect(() => {
    setError("");
    setConfirmationNotice("");
  }, [mode]);

  useEffect(() => {
    let alive = true;
    bluearcApi.getMe().then((res) => {
      if (alive && res.user) setLocation("/");
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [setLocation]);

  const strength = getPasswordStrength(password);
  const confirmIssue = passwordConfirmationIssue(password, confirmPassword);
  const strengthTone = strength.score < 30
    ? "weak"
    : strength.score < 50
      ? "fair"
      : strength.score < 75
        ? "good"
        : "strong";

  const switchMode = (next: AuthMode) => {
    setError("");
    setConfirmationNotice("");
    setLocation(next === "login" ? "/login" : "/register");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setConfirmationNotice("");

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("กรุณากรอกอีเมลให้ถูกต้อง");
      return;
    }

    if (mode === "signup") {
      if (password.length < 8) {
        setError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
        return;
      }
      if (confirmIssue === "required") {
        setError("กรุณากรอกยืนยันรหัสผ่านอีกครั้ง");
        return;
      }
      if (confirmIssue === "mismatch") {
        setError("รหัสผ่านทั้งสองช่องไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const result = await bluearcApi.signUp(trimmedEmail, password, displayName.trim());
        if (result.user) {
          setLocation("/");
          return;
        }
        setConfirmationNotice(result.message || "สร้างบัญชีแล้ว กรุณายืนยันอีเมลจากกล่องจดหมายก่อนเข้าสู่ระบบ");
      } else {
        await bluearcApi.signIn(trimmedEmail, password);
        setLocation("/");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ไม่สามารถดำเนินการได้ กรุณาลองใหม่");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-bg-glow auth-bg-glow-a" />
      <div className="auth-bg-glow auth-bg-glow-b" />

      <div className="auth-topbar">
        <Link href="/" className="auth-back-link">
          <ArrowLeft size={16} />
          <span>กลับหน้าร้าน</span>
        </Link>
        <span className="auth-brand-chip">
          <span className="brand-symbol"><span /></span>
          <span>Blue<span className="brand-blue">Arc</span></span>
        </span>
      </div>

      <motion.div
        className="auth-shell"
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
      >
        <aside className="auth-showcase">
          <div className="auth-showcase-top">
            <span className="auth-eyebrow"><Sparkles size={13} /> BLUEARC DIGITAL STORE</span>
            <h1>{mode === "login" ? "ยินดีต้อนรับกลับมา" : "เริ่มต้นบัญชี BlueArc"}</h1>
            <p>
              {mode === "login"
                ? "เข้าสู่ระบบเพื่อจัดการ Wallet เติมเครดิต และติดตามสถานะคำสั่งซื้อแบบเรียลไทม์"
                : "สร้างบัญชีสมาชิกเพียงครั้งเดียว เชื่อมต่อระบบ Wallet และประวัติคำสั่งซื้ออย่างปลอดภัย"}
            </p>
          </div>

          <div className="auth-perks">
            <div className="auth-perk-item">
              <span className="auth-perk-icon"><Wallet size={18} /></span>
              <div>
                <b>BlueArc Member Wallet</b>
                <small>เติมเงินผ่าน TrueMoney Gift และตรวจสอบยอดจาก Ledger จริง</small>
              </div>
            </div>
            <div className="auth-perk-item">
              <span className="auth-perk-icon"><ShieldCheck size={18} /></span>
              <div>
                <b>ความปลอดภัยระดับบัญชี</b>
                <small>เข้ารหัสเซสชันด้วย HttpOnly Cookie และระบบตรวจสอบ CSRF</small>
              </div>
            </div>
            <div className="auth-perk-item">
              <span className="auth-perk-icon"><BadgeCheck size={18} /></span>
              <div>
                <b>ติดตามคำสั่งซื้อครบถ้วน</b>
                <small>ดูประวัติการสั่งซื้อและหมายเหตุจากผู้ดูแลได้ทุกเมื่อ</small>
              </div>
            </div>
          </div>
        </aside>

        <section className="auth-card" aria-labelledby="auth-heading">
          <div className="auth-tabs" role="tablist" aria-label="สลับโหมดบัญชี">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={mode === "login" ? "auth-tab active" : "auth-tab"}
              onClick={() => switchMode("login")}
            >
              เข้าสู่ระบบ
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={mode === "signup" ? "auth-tab active" : "auth-tab"}
              onClick={() => switchMode("signup")}
            >
              สมัครสมาชิก
            </button>
          </div>

          <div className="auth-card-head">
            <span className="auth-lock-badge"><LockKeyhole size={20} /></span>
            <div>
              <h2 id="auth-heading">{mode === "login" ? "เข้าสู่ระบบสมาชิก" : "สร้างบัญชีสมาชิกใหม่"}</h2>
              <p>{mode === "login" ? "กรอกอีเมลและรหัสผ่านของคุณเพื่อดำเนินการต่อ" : "ตั้งค่ารหัสผ่านที่ปลอดภัยและยืนยันรหัสผ่านสองรอบ"}</p>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {confirmationNotice ? (
              <motion.div
                key="confirm-notice"
                className="auth-success-box"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <BadgeCheck size={24} />
                <h3>ยืนยันอีเมลของคุณ</h3>
                <p>{confirmationNotice}</p>
                <button type="button" className="auth-submit-btn" onClick={() => switchMode("login")}>
                  <span>ไปหน้าเข้าสู่ระบบ</span>
                  <ArrowRight size={16} />
                </button>
              </motion.div>
            ) : (
              <motion.form
                key={mode}
                className="auth-form"
                onSubmit={handleSubmit}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
              >
                {mode === "signup" && (
                  <label className="auth-field">
                    <span>ชื่อที่แสดง</span>
                    <div className="auth-input-wrap">
                      <User size={16} className="auth-input-icon" />
                      <input
                        type="text"
                        required
                        maxLength={80}
                        placeholder="เช่น BlueArc Member"
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                      />
                    </div>
                  </label>
                )}

                <label className="auth-field">
                  <span>อีเมล</span>
                  <div className="auth-input-wrap">
                    <Mail size={16} className="auth-input-icon" />
                    <input
                      type="email"
                      required
                      placeholder="name@example.com"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>รหัสผ่าน</span>
                  <div className="auth-input-wrap">
                    <LockKeyhole size={16} className="auth-input-icon" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={128}
                      placeholder={mode === "signup" ? "อย่างน้อย 8 ตัวอักษร" : "กรอกรหัสผ่านของคุณ"}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>

                {mode === "signup" && (
                  <>
                    <div className="auth-strength">
                      <div className="auth-strength-head">
                        <span>ความปลอดภัยของรหัสผ่าน</span>
                        <div className="auth-strength-meta">
                          <span className={`auth-strength-badge ${strengthTone}`}>{strength.label}</span>
                          <strong className={`auth-strength-pct ${strengthTone}`}>{strength.score}%</strong>
                        </div>
                      </div>
                      <div className="auth-strength-track" role="progressbar" aria-valuenow={strength.score} aria-valuemin={0} aria-valuemax={100}>
                        <div
                          className={`auth-strength-fill ${strengthTone}`}
                          style={{ width: `${strength.score}%` }}
                        />
                      </div>
                      <ul className="auth-rules">
                        {strength.rules.map((rule) => (
                          <li key={rule.id} className={rule.met ? "met" : ""}>
                            <span className="auth-rule-dot">
                              {rule.met ? <Check size={11} /> : <span />}
                            </span>
                            <span>{rule.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <label className="auth-field">
                      <span>ยืนยันรหัสผ่าน (กรอกซ้ำอีกครั้ง)</span>
                      <div className="auth-input-wrap">
                        <LockKeyhole size={16} className="auth-input-icon" />
                        <input
                          type={showConfirmPassword ? "text" : "password"}
                          required
                          minLength={8}
                          maxLength={128}
                          placeholder="กรอกรหัสผ่านเดิมอีกครั้ง"
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="auth-eye-btn"
                          onClick={() => setShowConfirmPassword((prev) => !prev)}
                          aria-label={showConfirmPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                        >
                          {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      {confirmPassword.length > 0 && (
                        <div className={`auth-match-pill ${confirmIssue === null ? "matched" : "mismatch"}`}>
                          {confirmIssue === null ? <Check size={13} /> : <X size={13} />}
                          <span>{confirmIssue === null ? "รหัสผ่านทั้งสองช่องตรงกันแล้ว" : "รหัสผ่านทั้งสองช่องยังไม่ตรงกัน"}</span>
                        </div>
                      )}
                    </label>
                  </>
                )}

                {error && (
                  <div className="auth-error-banner" role="alert">
                    <X size={15} />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" className="auth-submit-btn" disabled={busy}>
                  <span>{busy ? "กำลังตรวจสอบ…" : mode === "login" ? "เข้าสู่ระบบ" : "สมัครสมาชิก"}</span>
                  <ArrowRight size={16} />
                </button>
              </motion.form>
            )}
          </AnimatePresence>

          <div className="auth-footer-switch">
            <span>{mode === "login" ? "ยังไม่มีบัญชี BlueArc?" : "มีบัญชีอยู่แล้ว?"}</span>
            <button type="button" onClick={() => switchMode(mode === "login" ? "signup" : "login")}>
              {mode === "login" ? "สมัครสมาชิกเลย" : "เข้าสู่ระบบ"}
            </button>
          </div>
        </section>
      </motion.div>
    </div>
  );
}
