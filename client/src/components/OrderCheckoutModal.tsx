import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BadgeCheck, CheckCircle2, Loader2, Minus, PackageCheck, Plus, ShieldCheck, Wallet, X } from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import { bluearcApi, type BlueArcOrder, type PersonalDiscount } from "@/lib/bluearc-api";
import { sound } from "@/lib/sound";
import type { Product } from "@/types/store";

interface OrderCheckoutModalProps {
  product: Product | null;
  initialQuantity?: number;
  walletBalance: number | null;
  isAuthenticated: boolean;
  onRequestLogin: () => void;
  onRequestTopUp: () => void;
  onClose: () => void;
  onOrderCreated: (order: BlueArcOrder) => void;
  personalDiscount?: PersonalDiscount | null;
  onViewOrders: () => void;
}

type CheckoutStage = "details" | "submitting" | "confirmed";

function formatBaht(value: number) {
  return new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function newRequestKey() {
  return window.crypto.randomUUID();
}

export function OrderCheckoutModal({ product, initialQuantity = 1, walletBalance, isAuthenticated, onRequestLogin, onRequestTopUp, onClose, onOrderCreated, personalDiscount, onViewOrders }: OrderCheckoutModalProps) {
  const [stage, setStage] = useState<CheckoutStage>("details");
  const [quantity, setQuantity] = useState(initialQuantity);
  const [uid, setUid] = useState("");
  const [server, setServer] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [discountCashback, setDiscountCashback] = useState(0);
  const [error, setError] = useState("");
  const [confirmedOrder, setConfirmedOrder] = useState<BlueArcOrder | null>(null);
  const requestKeyRef = useRef<string | null>(null);
  const currentProductRef = useRef<string | null>(null);

  useEffect(() => {
    if (!product) return;
    if (currentProductRef.current !== product.id) {
      currentProductRef.current = product.id;
      requestKeyRef.current = null;
    }
    setStage("details");
    setQuantity(Math.min(initialQuantity, product.stockMode === "unlimited" ? 20 : Math.max(1, product.stock ?? 1), 20));
    setUid("");
    setServer("");
    setPromoCode("");
    setDiscountCashback(0);
    setError("");
    setConfirmedOrder(null);
  }, [product, initialQuantity]);

  if (!product) return null;

  const totalPrice = product.price * quantity;
  const savedAmount = product.oldPrice && product.oldPrice > product.price ? (product.oldPrice - product.price) * quantity : 0;
  const canPayWallet = walletBalance !== null && walletBalance >= totalPrice;
  const maxQuantity = Math.max(1, Math.min(20, product.stockMode === "unlimited" ? 20 : product.stock ?? 1));
  const inStock = product.stockMode === "unlimited" || (product.stock ?? 0) >= quantity;

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isAuthenticated) { onRequestLogin(); return; }
    if (!inStock) { setError(`สต็อกไม่เพียงพอ${product.stock === null ? "" : ` (เหลือ ${product.stock} ชิ้น)`}`); return; }
    if (walletBalance === null) { setError("กำลังโหลดข้อมูลกระเป๋าเงิน กรุณารอสักครู่แล้วลองใหม่"); return; }
    if (!canPayWallet) { onRequestTopUp(); return; }
    if (product.requiresUid && !uid.trim()) { setError("กรุณากรอก UID/ข้อมูลบัญชีให้ครบ"); return; }

    setError("");
    setStage("submitting");
    sound.playOrderStep();
    const requestKey = requestKeyRef.current || newRequestKey();
    requestKeyRef.current = requestKey;
    try {
      const result = await bluearcApi.checkout({
        productId: product.id,
        quantity,
        requestKey,
        targetAccount: product.requiresUid ? uid.trim() : "",
        targetServer: product.serverLabel ? server.trim() : "",
        ...(promoCode.trim() ? { promoCode: promoCode.trim().toUpperCase() } : {}),
      });
      setDiscountCashback(result.discountCashback ?? 0);
      const raw = result.order;
      if (!raw || typeof raw.id !== "string" || typeof raw.orderNumber !== "string" || typeof raw.status !== "string"
        || typeof raw.total !== "number" || !Number.isFinite(raw.total) || typeof raw.paymentMethod !== "string"
        || typeof raw.createdAt !== "string" || !Array.isArray(raw.items) || raw.items.length === 0
        || raw.items.some((item) => typeof item.productId !== "string" || typeof item.title !== "string"
          || !Number.isInteger(item.quantity) || item.quantity < 1 || typeof item.unitPrice !== "number")) {
        throw new Error("ยังไม่พบข้อมูลออเดอร์ครบถ้วน กรุณาเช็กในหน้าคำสั่งซื้ออีกครั้ง");
      }
      const order: BlueArcOrder = raw;
      setConfirmedOrder(order);
      setStage("confirmed");
      requestKeyRef.current = null;
      onOrderCreated(order);
      sound.playSuccess();
    } catch (cause) {
      setStage("details");
      setError(cause instanceof Error ? cause.message : "ไม่สามารถสั่งซื้อได้ กรุณาลองใหม่อีกครั้ง");
      // Keep the idempotency key after any uncertain result so retrying cannot charge twice.
    }
  };

  const close = () => {
    if (stage !== "submitting") onClose();
  };

  return <AnimatePresence>
    <motion.div className="checkout-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <motion.div className="checkout-modal" role="dialog" aria-modal="true" aria-labelledby="checkout-title" initial={{ opacity: 0, scale: .95, y: 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .96, y: 12 }} transition={{ type: "spring", stiffness: 320, damping: 28 }} onMouseDown={(event) => event.stopPropagation()}>
        <div className="checkout-header"><div className="checkout-header-title"><span className="checkout-eyebrow">{stage === "confirmed" ? "สั่งซื้อสำเร็จแล้ว" : stage === "submitting" ? "กำลังยืนยันคำสั่งซื้อ" : "ยืนยันคำสั่งซื้อ"}</span><h2 id="checkout-title">{product.title}</h2></div>{stage !== "submitting" && <button className="icon-button" onClick={close} aria-label="ปิดหน้าต่าง"><X size={18} /></button>}</div>

        {stage === "details" && <form className="checkout-body" onSubmit={submitOrder}>
          <div className="checkout-product-col"><div className="checkout-artwork-wrap"><ProductArtwork productId={product.id} tone={product.tone} size="detail" imageUrl={product.imageUrl || undefined} icon={product.icon} />{product.badge && <span className="checkout-badge">{product.badge}</span>}</div><div className="checkout-desc-box"><h3>รายละเอียดสินค้า</h3><p>{product.description || product.type}</p>{product.highlights.length > 0 && <ul>{product.highlights.map((item) => <li key={item}><BadgeCheck size={14} /><span>{item}</span></li>)}</ul>}</div></div>
          <div className="checkout-form-col"><div className="checkout-price-card"><div><small>ราคาต่อชิ้น · {product.stockMode === "unlimited" ? "ไม่จำกัดสต็อก" : `คงเหลือ ${product.stock ?? 0} ชิ้น`}</small><div className="checkout-price-line"><strong>{formatBaht(product.price)}</strong>{product.oldPrice && product.oldPrice > product.price && <del>{formatBaht(product.oldPrice)}</del>}</div></div><div className="qty-control"><button type="button" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="ลดจำนวน"><Minus size={14} /></button><span>{quantity}</span><button type="button" disabled={quantity >= maxQuantity} onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))} aria-label="เพิ่มจำนวน"><Plus size={14} /></button></div></div>
            {product.requiresUid && <div className="checkout-input-group"><label className="field-label">{product.uidLabel || "Player ID / UID"}<input required value={uid} onChange={(event) => setUid(event.target.value)} placeholder="กรอก UID หรือบัญชีปลายทาง" maxLength={100} /></label>{product.serverLabel && <label className="field-label">{product.serverLabel}<input value={server} onChange={(event) => setServer(event.target.value)} placeholder="กรอกเซิร์ฟเวอร์ (ถ้ามี)" maxLength={100} /></label>}</div>}
            <div className="payment-methods"><span className="payment-label">ช่องทางชำระเงิน</span><div className="payment-option selected"><span className="payment-icon wallet"><Wallet size={16} /></span><span className="payment-info"><b>BlueArc Wallet</b><small>{walletBalance === null ? "กำลังโหลดยอดเงิน" : `ยอดคงเหลือ ${formatBaht(walletBalance)}${!canPayWallet ? " · ยอดไม่พอ" : ""}`}</small></span><span className="payment-radio" /></div><p className="checkout-disabled-payment">ชำระเงินสะดวกและปลอดภัยผ่านกระเป๋าเงิน BlueArc ได้ทันที</p></div>
            <div className="checkout-input-group"><label className="field-label">โค้ดส่วนลด (ถ้ามี)<input value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} placeholder="กรอกโค้ดส่วนลด เช่น SALE10" maxLength={40} /></label></div>
            {personalDiscount && personalDiscount.percent > 0 && (
              <div className="checkout-vip-banner">
                <span>สิทธิ์พิเศษของคุณ: <b>ลดทั้งร้าน {personalDiscount.percent}%</b></span>
                <small>คืนส่วนลด {formatBaht((totalPrice * personalDiscount.percent) / 100)} เข้ากระเป๋าเงินทันทีหลังสั่งซื้อ</small>
              </div>
            )}
            <div className="checkout-summary"><div><span>ยอดชำระสุทธิ</span>{savedAmount > 0 && <small className="saved-pill">ประหยัด {formatBaht(savedAmount)}</small>}</div><strong>{formatBaht(totalPrice)}</strong></div>
            {error && <p className="checkout-stock-error" role="alert">{error}</p>}
            {!isAuthenticated && <p className="checkout-trust-note">กรุณาเข้าสู่ระบบสมาชิกก่อนชำระเงิน</p>}
            <button type="submit" className="primary-button checkout-submit-btn" disabled={!inStock || (isAuthenticated && walletBalance === null)}>{isAuthenticated ? walletBalance === null ? "ตรวจสอบ Wallet ก่อน" : canPayWallet ? `ยืนยันสั่งซื้อ · ${formatBaht(totalPrice)}` : "ยอดไม่พอ · ไปเติม Wallet" : "เข้าสู่ระบบเพื่อสั่งซื้อ"} <ArrowRight size={17} /></button>
            <p className="checkout-trust-note"><ShieldCheck size={14} /> ระบบตรวจสอบราคาและสต็อกให้เรียบร้อยก่อนตัดเงิน</p>
          </div>
        </form>}

        {stage === "submitting" && <div className="packing-stage"><div className="packing-hero"><motion.div className="packing-box-anim" animate={{ y: [0, -7, 0], rotate: [-1, 1, -1] }} transition={{ repeat: Infinity, duration: 1.2 }}><div className="packing-thumb"><ProductArtwork productId={product.id} tone={product.tone} size="thumb" imageUrl={product.imageUrl || undefined} icon={product.icon} /></div><span className="packing-badge-pulse"><Loader2 size={16} className="spin-icon" /></span></motion.div><div className="packing-status-text"><span className="order-ref-pill">กำลังตรวจสอบรายการ</span><h3>กำลังบันทึกคำสั่งซื้อและกระเป๋าเงิน</h3><p className="packing-live-msg">ระบบกำลังตรวจราคา สต็อก และยอดเงินคงเหลือของคุณ</p></div></div><div className="packing-progress-track"><motion.div className="packing-progress-fill" initial={{ width: "15%" }} animate={{ width: "80%" }} transition={{ duration: 1.3 }} /></div><div className="game-warning"><ShieldCheck size={16} /><span>กรุณารอสักครู่ ระบบกำลังยืนยันคำสั่งซื้อให้คุณ</span></div></div>}

        {stage === "confirmed" && confirmedOrder && <motion.div className="delivered-stage order-accepted-stage" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><div className="delivered-banner"><motion.div className="delivered-check" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 280, damping: 16 }}><CheckCircle2 size={31} /></motion.div><h3>{confirmedOrder.status === "completed" ? "สั่งซื้อและส่งมอบสำเร็จ!" : "บันทึกคำสั่งซื้อแล้ว"}</h3><p>{confirmedOrder.status === "completed" ? "รับสินค้าได้ทันทีในหน้าประวัติสั่งซื้อ" : "คำสั่งซื้อถูกบันทึกแล้ว ผู้ดูแลจะรีบดำเนินการให้เร็วที่สุด"}{discountCashback > 0 ? ` · คืนเงินส่วนลด ${formatBaht(discountCashback)} เข้ากระเป๋าแล้ว` : ""}</p></div><div className="delivered-summary-card"><ProductArtwork productId={product.id} tone={product.tone} size="thumb" imageUrl={product.imageUrl || undefined} icon={product.icon} /><div className="delivered-summary-info"><b>{product.title}</b><small>จำนวน {quantity} ชิ้น · {formatBaht(confirmedOrder.total)}</small><small className="delivered-target">เลขคำสั่งซื้อ {confirmedOrder.orderNumber}</small></div><span className="status-chip status-processing"><span />{confirmedOrder.status === "completed" ? "ส่งมอบแล้ว" : confirmedOrder.status === "processing" ? "รอดำเนินการ" : confirmedOrder.status}</span></div><div className="game-warning"><PackageCheck size={16} /><span>คำสั่งซื้อถูกบันทึกแล้ว โปรดติดตามสถานะในหน้าคำสั่งซื้อ</span></div><div className="delivered-actions"><button className="outline-button" onClick={() => { onClose(); onViewOrders(); }}>ดูคำสั่งซื้อ</button><button className="primary-button" onClick={onClose}>กลับไปหน้าร้าน <ArrowRight size={15} /></button></div></motion.div>}
      </motion.div>
    </motion.div>
  </AnimatePresence>;
}
