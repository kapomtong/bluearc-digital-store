import { useEffect, useState } from "react";
import { Check, Cookie, ShieldCheck, Sparkles } from "lucide-react";

const CONSENT_KEY = "bluearc.cookie_consent";

export function CookieConsentModal() {
  const [visible, setVisible] = useState(false);
  const [allowCache, setAllowCache] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_KEY);
      if (!saved) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, []);

  const accept = (mode: "all" | "essential") => {
    try {
      window.localStorage.setItem(CONSENT_KEY, mode);
      document.cookie = `bluearc_consent=${mode}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // ignore storage errors
    }
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="ba-cookie-scrim" role="dialog" aria-modal="true" aria-labelledby="ba-cookie-title">
      <div className="ba-cookie-card">
        <div className="ba-cookie-head">
          <span className="ba-cookie-orb" aria-hidden="true">
            <Cookie size={24} />
          </span>
          <div>
            <span className="ba-cookie-eyebrow">PRIVACY &amp; SPEED</span>
            <h2 id="ba-cookie-title">ขออนุญาตใช้งานคุกกี้ก่อนเข้าสู่เว็บไซต์</h2>
          </div>
        </div>

        <p className="ba-cookie-desc">
          เราใช้คุกกี้เพื่อรักษาความปลอดภัยของบัญชี การเข้าสู่ระบบ และช่วยจำแคชเพื่อให้หน้าเว็บ ยอดเงิน และหน้าแอดมินโหลดขึ้นทันทีโดยไม่ต้องรอนาน
        </p>

        <div className="ba-cookie-options">
          <div className="ba-cookie-opt is-locked">
            <div className="ba-cookie-opt-info">
              <ShieldCheck size={17} className="text-emerald-600 shrink-0" />
              <div>
                <strong>คุกกี้ที่จำเป็นต่อระบบ</strong>
                <small>ใช้สำหรับการเข้าสู่ระบบ ความปลอดภัย CSRF และตะกร้าสินค้า</small>
              </div>
            </div>
            <span className="ba-cookie-lock-pill">เปิดตลอด</span>
          </div>

          <label className="ba-cookie-opt is-interactive">
            <div className="ba-cookie-opt-info">
              <Sparkles size={17} className="text-sky-600 shrink-0" />
              <div>
                <strong>คุกกี้ช่วยจำ &amp; แคชโหลดไว</strong>
                <small>จดจำธีมร้านและแสดงข้อมูลจากแคชทันทีแล้วค่อยอัปเดตล่าสุด</small>
              </div>
            </div>
            <input
              type="checkbox"
              checked={allowCache}
              onChange={(e) => setAllowCache(e.target.checked)}
              className="ba-cookie-check"
            />
          </label>
        </div>

        <div className="ba-cookie-actions">
          <button type="button" className="ba-cookie-btn-sec" onClick={() => accept("essential")}>
            ยอมรับเฉพาะที่จำเป็น
          </button>
          <button
            type="button"
            className="ba-cookie-btn-pri"
            onClick={() => accept(allowCache ? "all" : "essential")}
          >
            <Check size={16} /> ยอมรับและเข้าสู่เว็บไซต์
          </button>
        </div>
      </div>
    </div>
  );
}
