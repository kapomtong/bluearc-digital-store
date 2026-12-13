import { useRef, useState, type ChangeEvent } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";

interface ImageUploadInputProps {
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  maxWidth?: number;
  compact?: boolean;
}

async function compressImageFile(file: File, maxWidth = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์ภาพไม่สำเร็จ"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ"));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
        const dataUrl = canvas.toDataURL(mime, 0.85);
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function ImageUploadInput({
  value,
  onChange,
  placeholder = "วางลิงก์ภาพ https://... หรือกดอัปโหลดจากเครื่อง",
  maxWidth = 1000,
  compact = false,
}: ImageUploadInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const dataUrl = await compressImageFile(file, maxWidth);
      onChange(dataUrl);
    } catch {
      undefined;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={compact ? "ba-img-upload-row is-compact" : "ba-img-upload-row"}>
      {value && !compact && (
        <img src={value} alt="" className="ba-img-upload-preview" />
      )}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => void handleFile(e)}
      />
      <button
        type="button"
        className="ba-upload-device-btn"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        title="อัปโหลดรูปจากเครื่อง"
      >
        {busy ? <Loader2 size={14} className="ba-spin" /> : <ImagePlus size={14} />}
        {!compact && <span>อัปโหลดจากเครื่อง</span>}
      </button>
      {value && (
        <button
          type="button"
          className="icon-button"
          onClick={() => onChange("")}
          title="ล้างรูปภาพ"
          aria-label="ล้างรูปภาพ"
        >
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}
