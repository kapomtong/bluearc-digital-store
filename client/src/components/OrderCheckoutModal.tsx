import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Box,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Minus,
  PackageCheck,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import { sound } from "@/lib/sound";
import type { OrderRecord, Product } from "@/types/store";

interface OrderCheckoutModalProps {
  product: Product | null;
  initialQuantity?: number;
  walletBalance: number;
  onClose: () => void;
  onOrderCreated: (order: OrderRecord, paidWithWallet: boolean) => void;
  onViewOrders: () => void;
}

type CheckoutStage = "details" | "preparing" | "delivered";

const packingMessages = [
  "รับคำสั่งซื้อเรียบร้อย กำลังส่งต่อให้ระบบคลังสินค้า...",
  "กำลังตรวจสอบยอดชำระและยืนยันความปลอดภัย...",
  "กำลังจัดเตรียมสินค้าและแพ็กออเดอร์ของคุณ...",
  "กำลังส่งมอบเข้าบัญชี / ออกรหัสสินค้าให้คุณ...",
];

function formatBaht(value: number) {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 0,
  }).format(value);
}

function generateDigitalCode(shortName: string) {
  const seg = () => Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${shortName.slice(0, 3).toUpperCase()}-${seg()}-${seg()}-${seg()}`;
}

export function OrderCheckoutModal({
  product,
  initialQuantity = 1,
  walletBalance,
  onClose,
  onOrderCreated,
  onViewOrders,
}: OrderCheckoutModalProps) {
  const [stage, setStage] = useState<CheckoutStage>("details");
  const [quantity, setQuantity] = useState(initialQuantity);
  const [uid, setUid] = useState("");
  const [server, setServer] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"wallet" | "promptpay" | "truemoney">("wallet");
  const [packingStep, setPackingStep] = useState(0);
  const [orderId, setOrderId] = useState("");
  const [generatedCode, setGeneratedCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [stockError, setStockError] = useState("");

  useEffect(() => {
    if (product) {
      setStage("details");
      setQuantity(Math.min(initialQuantity, product.stock ?? initialQuantity, 10));
      setUid("");
      setServer("");
      setPaymentMethod(walletBalance >= product.price * initialQuantity ? "wallet" : "promptpay");
      setPackingStep(0);
      setOrderId("");
      setGeneratedCode("");
      setCopied(false);
      setStockError("");
    }
  // Keep delivery confirmation visible after payment updates the wallet balance.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, initialQuantity]);

  useEffect(() => {
    if (stage !== "preparing" || !product) return;

    const timers: number[] = [];
    setPackingStep(0);
    sound.playOrderStep();

    timers.push(
      window.setTimeout(() => {
        setPackingStep(1);
        sound.playOrderStep();
      }, 650)
    );

    timers.push(
      window.setTimeout(() => {
        setPackingStep(2);
        sound.playOrderStep();
      }, 1550)
    );

    timers.push(
      window.setTimeout(() => {
        setPackingStep(3);
        sound.playOrderStep();
      }, 2650)
    );

    timers.push(
      window.setTimeout(() => {
        const code = !product.requiresUid ? generateDigitalCode(product.shortName) : undefined;
        if (code) setGeneratedCode(code);
        setStage("delivered");
        sound.playSuccess();
        onOrderCreated(
          {
            id: orderId,
            productId: product.id,
            productTitle: product.title,
            productTone: product.tone,
            productIcon: product.icon,
            quantity,
            date: "เมื่อสักครู่",
            amount: product.price * quantity,
            status: "completed",
            paymentMethod:
              paymentMethod === "wallet"
                ? "BlueArc Wallet"
                : paymentMethod === "promptpay"
                  ? "PromptPay QR"
                  : "TrueMoney Wallet",
            targetAccount: product.requiresUid
              ? `${uid || "ผู้เล่นทั่วไป"}${server ? ` (${server})` : ""}`
              : uid || "รับโค้ดทันทีหน้าเว็บ",
            digitalCode: code,
            note: product.type,
          },
          paymentMethod === "wallet"
        );
      }, 3600)
    );

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [stage]);

  if (!product) return null;

  const totalPrice = product.price * quantity;
  const savedAmount = product.oldPrice ? (product.oldPrice - product.price) * quantity : 0;
  const canPayWallet = walletBalance >= totalPrice;
  const maxQuantity = Math.max(1, Math.min(10, product.stock ?? 10));
  const canBuyStock = product.stock === undefined || quantity <= product.stock;

  const handleConfirmOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canBuyStock) {
      setStockError(`จำนวนที่เลือกเกินสต๊อกคงเหลือ ${product.stock} ชิ้น`);
      return;
    }
    if (paymentMethod === "wallet" && !canPayWallet) return;
    const newId = `BA-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
    setOrderId(newId);
    setStage("preparing");
  };

  const handleCopyCode = () => {
    if (!generatedCode) return;
    navigator.clipboard?.writeText(generatedCode).catch(() => {});
    setCopied(true);
    sound.playClick();
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      <motion.div
        className="checkout-scrim"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => {
          if (stage !== "preparing") onClose();
        }}
      >
        <motion.div
          className="checkout-modal"
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="checkout-header">
            <div className="checkout-header-title">
              <span className="checkout-eyebrow">
                {stage === "details" && "รายละเอียดสินค้า & สั่งซื้อ"}
                {stage === "preparing" && "กำลังจัดเตรียมสินค้า"}
                {stage === "delivered" && "จัดส่งสำเร็จเรียบร้อย"}
              </span>
              <h2>{product.title}</h2>
            </div>
            {stage !== "preparing" && (
              <button className="icon-button" onClick={onClose} aria-label="ปิดหน้าต่าง">
                <X size={18} />
              </button>
            )}
          </div>

          {stage === "details" && (
            <form className="checkout-body" onSubmit={handleConfirmOrder}>
              <div className="checkout-product-col">
                <div className="checkout-artwork-wrap">
                  <ProductArtwork productId={product.id} tone={product.tone} size="detail" imageUrl={product.imageUrl} />
                  {product.badge && <span className="checkout-badge">{product.badge}</span>}
                </div>

                <div className="checkout-meta-strip">
                  <span>
                    <Star size={14} className="star-icon" /> <b>{product.rating}</b> ({product.sold} ขายแล้ว)
                  </span>
                  <span>
                    <Zap size={14} className="zap-icon" /> {product.deliverySpeed}
                  </span>
                </div>

                <div className="checkout-desc-box">
                  <h3>เกี่ยวกับแพ็กเกจนี้</h3>
                  <p>{product.description}</p>
                  <ul>
                    {product.highlights.map((item) => (
                      <li key={item}>
                        <BadgeCheck size={14} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="checkout-form-col">
                <div className="checkout-price-card">
                  <div>
                    <small>ราคาต่อชิ้น · {product.stock === undefined ? "พร้อมจำหน่าย" : `คงเหลือ ${product.stock} ชิ้น`}</small>
                    <div className="checkout-price-line">
                      <strong>{formatBaht(product.price)}</strong>
                      {product.oldPrice && <del>{formatBaht(product.oldPrice)}</del>}
                    </div>
                  </div>
                  <div className="qty-control">
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setQuantity((q) => Math.max(1, q - 1));
                        setStockError("");
                      }}
                      aria-label="ลดจำนวน"
                    >
                      <Minus size={14} />
                    </button>
                    <span>{quantity}</span>
                    <button
                      type="button"
                      onClick={() => {
                        sound.playClick();
                        setQuantity((q) => Math.min(maxQuantity, q + 1));
                        setStockError("");
                      }}
                      aria-label="เพิ่มจำนวน"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                {product.requiresUid ? (
                  <div className="checkout-input-group">
                    <label className="field-label">
                      {product.uidLabel || "Player ID / UID"}
                      <input
                        required
                        value={uid}
                        onChange={(e) => setUid(e.target.value)}
                        placeholder="กรอก UID หรือเลขบัญชีผู้เล่น เช่น 123456789"
                      />
                    </label>
                    {product.serverLabel && (
                      <label className="field-label">
                        {product.serverLabel}
                        <input
                          value={server}
                          onChange={(e) => setServer(e.target.value)}
                          placeholder="เช่น 2001 หรือ Asia"
                        />
                      </label>
                    )}
                  </div>
                ) : (
                  <label className="field-label">
                    อีเมลสำหรับรับสำเนาโค้ด (ไม่บังคับ)
                    <input
                      type="email"
                      value={uid}
                      onChange={(e) => setUid(e.target.value)}
                      placeholder="name@example.com (หรือรับโค้ดบนหน้าจอทันที)"
                    />
                  </label>
                )}

                <div className="payment-methods">
                  <span className="payment-label">เลือกช่องทางชำระเงิน</span>
                  <button
                    type="button"
                    className={`payment-option ${paymentMethod === "wallet" ? "selected" : ""} ${!canPayWallet ? "disabled" : ""}`}
                    onClick={() => {
                      if (canPayWallet) {
                        sound.playClick();
                        setPaymentMethod("wallet");
                      }
                    }}
                  >
                    <span className="payment-icon wallet">
                      <Wallet size={16} />
                    </span>
                    <span className="payment-info">
                      <b>BlueArc Wallet</b>
                      <small>
                        คงเหลือ {formatBaht(walletBalance)}
                        {!canPayWallet ? " (ยอดไม่พอ)" : ""}
                      </small>
                    </span>
                    <span className="payment-radio" />
                  </button>

                  <button
                    type="button"
                    className={`payment-option ${paymentMethod === "promptpay" ? "selected" : ""}`}
                    onClick={() => {
                      sound.playClick();
                      setPaymentMethod("promptpay");
                    }}
                  >
                    <span className="payment-icon qr">
                      <CreditCard size={16} />
                    </span>
                    <span className="payment-info">
                      <b>PromptPay QR</b>
                      <small>สแกนจ่ายทันที ไม่มีค่าธรรมเนียม</small>
                    </span>
                    <span className="payment-radio" />
                  </button>

                  <button
                    type="button"
                    className={`payment-option ${paymentMethod === "truemoney" ? "selected" : ""}`}
                    onClick={() => {
                      sound.playClick();
                      setPaymentMethod("truemoney");
                    }}
                  >
                    <span className="payment-icon tm">T</span>
                    <span className="payment-info">
                      <b>TrueMoney Wallet</b>
                      <small>ตัดยอดไว ยืนยันอัตโนมัติ</small>
                    </span>
                    <span className="payment-radio" />
                  </button>
                </div>

                <div className="checkout-summary">
                  <div>
                    <span>ยอดชำระสุทธิ</span>
                    {savedAmount > 0 && <small className="saved-pill">ประหยัด {formatBaht(savedAmount)}</small>}
                  </div>
                  <strong>{formatBaht(totalPrice)}</strong>
                </div>

                  {stockError && <p className="checkout-stock-error" role="alert">{stockError}</p>}
                  <button type="submit" className="primary-button checkout-submit-btn" disabled={!canBuyStock || (paymentMethod === "wallet" && !canPayWallet)}>
                  ยืนยันสั่งซื้อ · {formatBaht(totalPrice)} <ArrowRight size={17} />
                </button>
                <p className="checkout-trust-note">
                  <ShieldCheck size={14} /> ระบบจัดเตรียมสินค้าอัตโนมัติ · รับประกันของแท้ 100%
                </p>
              </div>
            </form>
          )}

          {stage === "preparing" && (
            <div className="packing-stage">
              <div className="packing-hero">
                <motion.div
                  className="packing-box-anim"
                  animate={{
                    y: [0, -8, 0],
                    rotate: [-2, 2, -2],
                    scale: [1, 1.04, 1],
                  }}
                  transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                >
                  <div className="packing-thumb">
                    <ProductArtwork productId={product.id} tone={product.tone} size="thumb" imageUrl={product.imageUrl} />
                  </div>
                  <span className="packing-badge-pulse">
                    <Box size={16} />
                  </span>
                </motion.div>

                <div className="packing-status-text">
                  <span className="order-ref-pill">ออเดอร์ #{orderId}</span>
                  <h3>ร้านกำลังจัดเตรียมสินค้าให้คุณ...</h3>
                  <motion.p
                    key={packingStep}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="packing-live-msg"
                  >
                    <Loader2 size={14} className="spin-icon" /> {packingMessages[packingStep]}
                  </motion.p>
                </div>
              </div>

              <div className="packing-progress-track">
                <motion.div
                  className="packing-progress-fill"
                  initial={{ width: "12%" }}
                  animate={{ width: `${(packingStep + 1) * 24}%` }}
                  transition={{ duration: 0.55, ease: "easeOut" }}
                />
              </div>

              <div className="packing-timeline">
                {[
                  { title: "รับคำสั่งซื้อแล้ว", sub: `รายการ ${product.title} × ${quantity}`, icon: CheckCircle2 },
                  { title: "ยืนยันการชำระเงิน", sub: "ตรวจสอบยอดเรียบร้อย", icon: ShieldCheck },
                  { title: "กำลังแพ็กและเตรียมสินค้า", sub: "ดึงข้อมูลจากคลังสินค้า", icon: Box },
                  { title: "กำลังจัดส่งให้คุณ", sub: "เตรียมส่งมอบเข้าบัญชี / ออกโค้ด", icon: Truck },
                ].map((step, idx) => {
                  const Icon = step.icon;
                  const done = packingStep > idx;
                  const current = packingStep === idx;
                  return (
                    <div key={step.title} className={`timeline-step ${done ? "done" : ""} ${current ? "current" : ""}`}>
                      <div className="timeline-dot">
                        {done ? <Check size={14} /> : <Icon size={14} />}
                      </div>
                      <div>
                        <b>{step.title}</b>
                        <small>{step.sub}</small>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {stage === "delivered" && (
            <motion.div
              className="delivered-stage"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="delivered-banner">
                <motion.div
                  className="delivered-check"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 280, damping: 16 }}
                >
                  <PackageCheck size={32} />
                </motion.div>
                <h3>จัดส่งสินค้าสำเร็จแล้ว!</h3>
                <p>ขอบคุณที่ไว้วางใจ BlueArc Store ออเดอร์ #{orderId} เสร็จสมบูรณ์</p>
              </div>

              <div className="delivered-summary-card">
              <ProductArtwork productId={product.id} tone={product.tone} size="thumb" imageUrl={product.imageUrl} />
                <div className="delivered-summary-info">
                  <b>{product.title}</b>
                  <small>
                    จำนวน {quantity} ชิ้น · ยอดรวม {formatBaht(totalPrice)}
                  </small>
                  <small className="delivered-target">
                    {product.requiresUid
                      ? `เติมเข้าบัญชี: ${uid || "ผู้เล่นทั่วไป"}${server ? ` (Server ${server})` : ""}`
                      : "สถานะ: ออกโค้ดดิจิทัลเรียบร้อย"}
                  </small>
                </div>
                <span className="delivered-pill">
                  <Sparkles size={13} /> สำเร็จ
                </span>
              </div>

              {generatedCode && (
                <div className="digital-code-box">
                  <span className="code-box-label">รหัสโค้ดสินค้าของคุณ (คลิกเพื่อคัดลอก)</span>
                  <div className="code-box-row">
                    <code>{generatedCode}</code>
                    <button type="button" onClick={handleCopyCode} className="copy-code-btn">
                      {copied ? <Check size={15} /> : <Copy size={15} />}
                      <span>{copied ? "คัดลอกแล้ว" : "คัดลอก"}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="delivered-actions">
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => {
                    onClose();
                    onViewOrders();
                  }}
                >
                  ดูประวัติคำสั่งซื้อ
                </button>
                <button type="button" className="primary-button" onClick={onClose}>
                  เลือกซื้อสินค้าต่อ <ArrowRight size={16} />
                </button>
              </div>
            </motion.div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
