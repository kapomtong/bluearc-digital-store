import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  Check,
  ImagePlus,
  LoaderCircle,
  Minus,
  Move,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";

export const presets = {
  product: { width: 1000, height: 1000, label: "สินค้า" },
  popup_announcement: { width: 1000, height: 1000, label: "ประกาศป๊อปอัป" },
  logo: { width: 512, height: 512, label: "โลโก้" },
  profile_avatar: { width: 512, height: 512, label: "รูปโปรไฟล์" },
  topup_instructions: { width: 1000, height: 1000, label: "วิธีเติมเงิน" },
  category_banner: { width: 1640, height: 450, label: "แบนเนอร์หมวดหมู่" },
  hero_slider: { width: 2000, height: 500, label: "สไลด์หน้าแรก" },
  announcement_list: { width: 1280, height: 720, label: "รายการประกาศ" },
  desktop_background: { width: 1920, height: 1080, label: "พื้นหลังเดสก์ท็อป" },
  side_announcement: { width: 500, height: 1000, label: "ประกาศด้านข้าง" },
  help_button: { width: 1000, height: 500, label: "ปุ่มช่วยเหลือ" },
  tablet_background: { width: 1024, height: 1366, label: "พื้นหลังแท็บเล็ต" },
  mobile_background: { width: 1080, height: 1920, label: "พื้นหลังมือถือ" },
} as const;

export type ImageCropperPreset = keyof typeof presets;

export type ImageCropperResult = {
  dataUrl: string;
  width: number;
  height: number;
  /** x/y are the top-left crop coordinates in the original image's pixels. */
  crop: { x: number; y: number; zoom: number };
};

type ImageCropperProps = {
  file: File;
  preset: ImageCropperPreset;
  onCancel: () => void;
  onSave: (result: ImageCropperResult) => void;
};

type LoadedImage = { width: number; height: number };
type DragState = { pointerId: number; startX: number; startY: number; offsetX: number; offsetY: number };

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

const styles: Record<string, CSSProperties> = {
  overlay: {
    position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center",
    padding: 16, background: "rgba(12, 16, 28, .72)", backdropFilter: "blur(5px)",
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
  dialog: {
    display: "flex", flexDirection: "column", width: "min(100%, 900px)", maxHeight: "min(92vh, 900px)",
    overflow: "hidden", border: "1px solid #e5e7eb", borderRadius: 18, background: "#fff",
    color: "#172033", boxShadow: "0 28px 90px rgba(0,0,0,.32)",
  },
  header: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "20px 24px", borderBottom: "1px solid #edf0f4" },
  heading: { margin: 0, fontSize: 18, lineHeight: 1.3, fontWeight: 700, letterSpacing: "-.02em" },
  subheading: { margin: "5px 0 0", color: "#687386", fontSize: 13 },
  close: { display: "grid", placeItems: "center", flex: "0 0 auto", width: 38, height: 38, border: "1px solid #e2e6ec", borderRadius: 10, background: "#fff", color: "#475467", cursor: "pointer" },
  body: { display: "flex", flex: "1 1 auto", minHeight: 0, overflow: "auto", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 28, padding: "24px" },
  stageColumn: { display: "flex", flex: "1 1 460px", minWidth: 0, flexDirection: "column", alignItems: "center", gap: 12 },
  stage: { position: "relative", flex: "0 0 auto", maxWidth: "100%", overflow: "hidden", borderRadius: 12, backgroundColor: "#151a25", backgroundImage: "linear-gradient(45deg, #222936 25%, transparent 25%), linear-gradient(-45deg, #222936 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #222936 75%), linear-gradient(-45deg, transparent 75%, #222936 75%)", backgroundSize: "20px 20px", backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0", boxShadow: "0 6px 24px rgba(16,24,40,.18)", touchAction: "none", userSelect: "none", cursor: "grab" },
  stageImage: { position: "absolute", top: "50%", left: "50%", maxWidth: "none", maxHeight: "none", pointerEvents: "none", userSelect: "none", transformOrigin: "center center", willChange: "transform" },
  stageEmpty: { position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 24, color: "#d0d5dd", textAlign: "center", fontSize: 14 },
  hint: { display: "flex", alignItems: "center", justifyContent: "center", gap: 7, margin: 0, color: "#687386", fontSize: 12 },
  controls: { display: "flex", flex: "0 1 275px", flexDirection: "column", gap: 20, width: "min(100%, 275px)" },
  infoCard: { padding: 16, border: "1px solid #e7eaf0", borderRadius: 12, background: "#fafbfc" },
  infoTitle: { margin: 0, color: "#344054", fontSize: 13, fontWeight: 700 },
  dimensions: { margin: "7px 0 0", color: "#667085", fontSize: 13 },
  zoomHeader: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  zoomValue: { color: "#344054", fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums" },
  zoomRow: { display: "flex", alignItems: "center", gap: 10 },
  zoomButton: { display: "grid", flex: "0 0 auto", placeItems: "center", width: 30, height: 30, border: "1px solid #dfe3ea", borderRadius: 8, background: "#fff", color: "#475467" },
  slider: { width: "100%", margin: 0, accentColor: "#4f46e5", cursor: "pointer" },
  note: { margin: "10px 0 0", color: "#7a8494", fontSize: 12, lineHeight: 1.5 },
  error: { padding: "11px 13px", border: "1px solid #fecaca", borderRadius: 10, background: "#fff1f2", color: "#b42318", fontSize: 13, lineHeight: 1.45 },
  footer: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "16px 24px", borderTop: "1px solid #edf0f4" },
  footerNote: { color: "#7a8494", fontSize: 12 },
  actions: { display: "flex", flex: "0 0 auto", gap: 9 },
  button: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 40, padding: "0 15px", border: "1px solid #dfe3ea", borderRadius: 10, background: "#fff", color: "#344054", fontSize: 13, fontWeight: 600, cursor: "pointer" },
  primary: { borderColor: "#4f46e5", background: "#4f46e5", color: "#fff" },
  disabled: { opacity: 0.55, cursor: "not-allowed" },
};

export function ImageCropper({ file, preset, onCancel, onSave }: ImageCropperProps) {
  const target = presets[preset];
  const aspectRatio = target.width / target.height;
  const stageMaxWidth = useMemo(() => {
    if (typeof window === "undefined") return 560;
    return Math.max(180, Math.min(640, window.innerHeight * 0.55 * aspectRatio));
  }, [aspectRatio]);

  const [source, setSource] = useState("");
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    setImage(null);
    setSource("");
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setError("");
    setLoading(true);

    if (!file.type.startsWith("image/")) {
      setError("ไฟล์ที่เลือกไม่ใช่รูปภาพ กรุณาเลือกไฟล์ภาพอีกครั้ง");
      setLoading(false);
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError("ไฟล์มีขนาดเกิน 8 MB กรุณาเลือกไฟล์ที่มีขนาดเล็กกว่า");
      setLoading(false);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setSource(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const baseScale = image && stageRef.current
    ? Math.max(stageRef.current.clientWidth / image.width, stageRef.current.clientHeight / image.height)
    : 0;
  const renderedWidth = image ? image.width * baseScale * zoom : 0;
  const renderedHeight = image ? image.height * baseScale * zoom : 0;
  const clampOffset = (x: number, y: number, width = renderedWidth, height = renderedHeight) => {
    const stage = stageRef.current;
    if (!stage) return { x, y };
    const maxX = Math.max(0, (width - stage.clientWidth) / 2);
    const maxY = Math.max(0, (height - stage.clientHeight) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
  };

  const changeZoom = (nextZoom: number) => {
    const safeZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
    setZoom(safeZoom);
    if (image) {
      const nextWidth = image.width * baseScale * safeZoom;
      const nextHeight = image.height * baseScale * safeZoom;
      setOffset((current) => clampOffset(current.x, current.y, nextWidth, nextHeight));
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!image || saving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: offset.x, offsetY: offset.y };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    setOffset(clampOffset(drag.offsetX + event.clientX - drag.startX, drag.offsetY + event.clientY - drag.startY));
  };

  const finishPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const exportImage = async () => {
    if (!image || !imageRef.current || !stageRef.current || saving) return;
    setSaving(true);
    setError("");
    try {
      const stageWidth = stageRef.current.clientWidth;
      const stageHeight = stageRef.current.clientHeight;
      const scale = Math.max(stageWidth / image.width, stageHeight / image.height) * zoom;
      const cropWidth = stageWidth / scale;
      const cropHeight = stageHeight / scale;
      const cropX = Math.min(image.width - cropWidth, Math.max(0, (renderedWidth - stageWidth) / (2 * scale) - offset.x / scale));
      const cropY = Math.min(image.height - cropHeight, Math.max(0, (renderedHeight - stageHeight) / (2 * scale) - offset.y / scale));
      const canvas = document.createElement("canvas");
      canvas.width = target.width;
      canvas.height = target.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("เบราว์เซอร์ไม่สามารถสร้างภาพครอปได้");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(imageRef.current, cropX, cropY, cropWidth, cropHeight, 0, 0, target.width, target.height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error("ไม่สามารถแปลงภาพเป็น WebP ได้")), "image/webp", 0.92);
      });
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("ไม่สามารถอ่านภาพที่ครอปได้"));
        reader.onerror = () => reject(new Error("ไม่สามารถอ่านภาพที่ครอปได้"));
        reader.readAsDataURL(blob);
      });
      onSave({ dataUrl, width: target.width, height: target.height, crop: { x: cropX, y: cropY, zoom } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เกิดข้อผิดพลาดระหว่างเตรียมภาพ");
    } finally {
      setSaving(false);
    }
  };

  const buttonStyle = (primary = false, disabled = false): CSSProperties => ({
    ...styles.button,
    ...(primary ? styles.primary : {}),
    ...(disabled ? styles.disabled : {}),
  });

  return (
    <div style={styles.overlay} role="presentation">
      <section style={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="image-cropper-title">
        <header style={styles.header}>
          <div>
            <h2 id="image-cropper-title" style={styles.heading}>จัดตำแหน่งรูปภาพ</h2>
            <p style={styles.subheading}>ลากรูปเพื่อเลื่อนตำแหน่ง แล้วปรับซูมให้พอดีกับกรอบ</p>
          </div>
          <button type="button" style={styles.close} onClick={onCancel} aria-label="ยกเลิกและปิด">
            <X size={19} />
          </button>
        </header>

        <div style={styles.body}>
          <div style={styles.stageColumn}>
            <div
              ref={stageRef}
              style={{ ...styles.stage, width: `min(100%, ${stageMaxWidth}px)`, aspectRatio: `${target.width} / ${target.height}`, cursor: image ? (dragRef.current ? "grabbing" : "grab") : "default" }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishPointer}
              onPointerCancel={finishPointer}
              aria-label={`ตัวอย่างพื้นที่ครอป ${target.width} คูณ ${target.height} พิกเซล`}
            >
              {source && (
                <img
                  ref={imageRef}
                  src={source}
                  alt="ตัวอย่างภาพที่กำลังครอป"
                  draggable={false}
                  onLoad={(event) => {
                    const loaded = { width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight };
                    if (!loaded.width || !loaded.height) {
                      setError("ไม่สามารถอ่านขนาดของรูปภาพนี้ได้");
                      setLoading(false);
                      return;
                    }
                    setImage(loaded);
                    setLoading(false);
                  }}
                  onError={() => { setError("ไม่สามารถเปิดไฟล์ภาพนี้ได้ กรุณาเลือกไฟล์ภาพอื่น"); setLoading(false); }}
                  style={{ ...styles.stageImage, width: renderedWidth || "auto", height: renderedHeight || "auto", transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px)` }}
                />
              )}
              {(!image || loading) && (
                <div style={styles.stageEmpty}>
                  {loading ? <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}><LoaderCircle size={18} className="image-cropper-spin" /> กำลังเตรียมรูปภาพ…</span> : <span><ImagePlus size={22} style={{ display: "block", margin: "0 auto 8px" }} />ตัวอย่างรูปภาพจะแสดงที่นี่</span>}
                </div>
              )}
            </div>
            <p style={styles.hint}><Move size={14} /> ลากรูปในกรอบเพื่อจัดตำแหน่ง · ตัวอย่างนี้คือภาพส่วนที่จะบันทึก</p>
          </div>

          <aside style={styles.controls}>
            <div style={styles.infoCard}>
              <p style={styles.infoTitle}>ขนาดภาพปลายทาง · {target.label}</p>
              <p style={styles.dimensions}>{target.width.toLocaleString()} × {target.height.toLocaleString()} px · WebP</p>
            </div>

            <div style={styles.infoCard}>
              <div style={styles.zoomHeader}>
                <label htmlFor="image-cropper-zoom" style={styles.infoTitle}>ซูมภาพ</label>
                <span style={styles.zoomValue}>{Math.round(zoom * 100)}%</span>
              </div>
              <div style={styles.zoomRow}>
                <button type="button" style={styles.zoomButton} aria-label="ลดซูม" onClick={() => changeZoom(zoom - 0.1)} disabled={!image || zoom <= MIN_ZOOM}><Minus size={15} /></button>
                <input id="image-cropper-zoom" type="range" min={MIN_ZOOM} max={MAX_ZOOM} step="0.01" value={zoom} onChange={(event) => changeZoom(Number(event.target.value))} disabled={!image} style={styles.slider} />
                <button type="button" style={styles.zoomButton} aria-label="เพิ่มซูม" onClick={() => changeZoom(zoom + 0.1)} disabled={!image || zoom >= MAX_ZOOM}><Plus size={15} /></button>
              </div>
              <p style={styles.note}>ซูม 100% คือขนาดที่พอดีกับกรอบ หากต้องการเห็นรายละเอียดเพิ่มให้เลื่อนแถบไปทางขวา</p>
            </div>

            {error && <div role="alert" style={styles.error}>{error}</div>}
            {loading && !error && <p style={{ ...styles.note, display: "inline-flex", alignItems: "center", gap: 7 }}><LoaderCircle size={15} /> กำลังโหลดรูปภาพ…</p>}
          </aside>
        </div>

        <footer style={styles.footer}>
          <span style={styles.footerNote}>ไฟล์ภาพสูงสุด 8 MB</span>
          <div style={styles.actions}>
            <button type="button" style={buttonStyle()} onClick={onCancel}><RotateCcw size={15} /> ยกเลิก</button>
            <button type="button" style={buttonStyle(true, !image || loading || saving || !!error)} onClick={exportImage} disabled={!image || loading || saving || !!error}>
              {saving ? <LoaderCircle size={16} className="image-cropper-spin" /> : <Check size={16} />}
              {saving ? "กำลังเตรียมไฟล์…" : "ใช้ภาพนี้"}
            </button>
          </div>
        </footer>
      </section>
      <style>{`@keyframes image-cropper-spin { to { transform: rotate(360deg); } } .image-cropper-spin { animation: image-cropper-spin .9s linear infinite; } @media (max-width: 600px) { .image-cropper-dialog-body { gap: 18px; } }`}</style>
    </div>
  );
}

export default ImageCropper;
