import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, PackagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { ProductArtwork } from "@/components/ProductArtwork";
import type { DemoStoreState } from "@/lib/demo-store";
import type { Product, ProductTone } from "@/types/store";

interface ProductDraft extends Omit<Product, "price" | "oldPrice" | "discountPercent"> {
  regularPrice: number;
  discountPercent: number;
}

const tones: ProductTone[] = ["mint", "coral", "amber", "blue", "lavender", "sand"];
const toneLabels: Record<ProductTone, string> = { mint: "มิ้นต์", coral: "คอรัล", amber: "อำพัน", blue: "ฟ้า", lavender: "ม่วง", sand: "ทราย" };

function makeDraft(product?: Product, categories: string[] = []): ProductDraft {
  if (product) {
    const regularPrice = product.oldPrice ?? product.price;
    return { ...product, regularPrice, discountPercent: product.discountPercent ?? (product.oldPrice ? Math.round((1 - product.price / product.oldPrice) * 100) : 0) };
  }
  return {
    id: 0,
    title: "",
    shortName: "NEW",
    type: "สินค้าใหม่",
    category: categories[0] ?? "เติมเกม",
    regularPrice: 100,
    discountPercent: 0,
    stock: 0,
    tone: "blue",
    icon: "◆",
    sold: "0",
    rating: "ใหม่",
    deliverySpeed: "รับโค้ดทันที",
    description: "สินค้า DEMO เพิ่มใหม่",
    highlights: [],
    requiresUid: false,
  };
}

async function compressImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("เลือกไฟล์รูปภาพเท่านั้น");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("อ่านไฟล์ภาพไม่สำเร็จ");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.78);
}

export function ProductManager({ store, onChange, notify }: { store: DemoStoreState; onChange: (next: DemoStoreState) => void; notify: (message: string) => void }) {
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [newCategory, setNewCategory] = useState("");
  const filteredProducts = useMemo(() => store.products.filter((product) => `${product.title} ${product.category} ${product.type}`.toLowerCase().includes(query.toLowerCase())), [store.products, query]);

  const beginEdit = (product?: Product) => setDraft(makeDraft(product, store.categories));
  const setField = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => setDraft((current) => current ? { ...current, [key]: value } : current);

  const saveProduct = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const title = draft.title.trim();
    const category = draft.category.trim();
    const regularPrice = Math.max(0, Number(draft.regularPrice) || 0);
    const discountPercent = Math.min(90, Math.max(0, Number(draft.discountPercent) || 0));
    if (!title || !category || regularPrice <= 0) {
      notify("กรอกชื่อสินค้า หมวดหมู่ และราคาปกติให้ครบ");
      return;
    }
    const nextProduct: Product = {
      ...draft,
      id: draft.id || Math.max(0, ...store.products.map((item) => item.id)) + 1,
      title,
      category,
      shortName: draft.shortName.trim() || title.slice(0, 8).toUpperCase(),
      price: Math.round(regularPrice * (100 - discountPercent) / 100),
      oldPrice: discountPercent > 0 ? regularPrice : undefined,
      discountPercent: discountPercent || undefined,
      stock: Math.max(0, Math.floor(Number(draft.stock) || 0)),
      badge: draft.badge?.trim() || undefined,
      imageUrl: draft.imageUrl?.trim() || undefined,
    };
    const products = draft.id
      ? store.products.map((item) => item.id === draft.id ? nextProduct : item)
      : [...store.products, nextProduct];
    const categories = store.categories.includes(category) ? store.categories : [...store.categories, category];
    onChange({ ...store, products, categories });
    setDraft(null);
    notify(`${draft.id ? "บันทึกการแก้ไข" : "เพิ่มสินค้า"} ${title} ในข้อมูล DEMO แล้ว`);
  };

  const deleteProduct = (product: Product) => {
    if (!window.confirm(`ลบ ${product.title} ออกจากแค็ตตาล็อก DEMO หรือไม่?`)) return;
    onChange({ ...store, products: store.products.filter((item) => item.id !== product.id) });
    notify(`ลบ ${product.title} แล้ว`);
  };

  const addCategory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = newCategory.trim();
    if (!name) return;
    if (store.categories.some((category) => category.toLowerCase() === name.toLowerCase())) {
      notify("มีหมวดหมู่นี้อยู่แล้ว");
      return;
    }
    onChange({ ...store, categories: [...store.categories, name] });
    setNewCategory("");
    notify(`เพิ่มหมวดหมู่ ${name} แล้ว`);
  };

  const deleteCategory = (category: string) => {
    if (store.products.some((product) => product.category === category)) {
      notify("ย้ายหรือลบสินค้าที่ใช้หมวดหมู่นี้ก่อน");
      return;
    }
    onChange({ ...store, categories: store.categories.filter((item) => item !== category) });
    notify(`ลบหมวดหมู่ ${category} แล้ว`);
  };

  const handleImageFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !draft) return;
    try {
      const imageUrl = await compressImage(file);
      setField("imageUrl", imageUrl);
      notify("ปรับขนาดรูปและเพิ่มในตัวอย่างสินค้าแล้ว");
    } catch (error) {
      notify(error instanceof Error ? error.message : "อ่านไฟล์รูปไม่สำเร็จ");
    }
    event.target.value = "";
  };

  return <div className="product-manager">
    <section className="admin-card category-manager-card">
      <div className="admin-card-heading"><div><h2>หมวดหมู่สินค้า</h2><p>เพิ่ม/ลบหมวดหมู่ได้ในข้อมูลตัวอย่างนี้</p></div></div>
      <div className="category-chip-list">{store.categories.map((category) => <span className="category-chip" key={category}>{category}<button type="button" aria-label={`ลบหมวดหมู่ ${category}`} onClick={() => deleteCategory(category)}><X size={13} /></button></span>)}</div>
      <form className="add-category-form" onSubmit={addCategory}><input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="ชื่อหมวดหมู่ใหม่" /><button className="admin-export-btn" type="submit"><Plus size={14} /> เพิ่มหมวดหมู่</button></form>
    </section>

    <section className="admin-card product-manager-card">
      <div className="product-manager-toolbar"><label className="admin-search"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาสินค้า..." /></label><button className="admin-export-btn" onClick={() => beginEdit()}><PackagePlus size={15} /> เพิ่มสินค้า</button></div>
      {filteredProducts.length ? <div className="editable-product-list">{filteredProducts.map((product) => <article className="editable-product-row" key={product.id}>
        <ProductArtwork productId={product.id} tone={product.tone} size="thumb" imageUrl={product.imageUrl} />
        <div className="editable-product-info"><b>{product.title}</b><small>{product.category} · {product.type}</small><span>{product.oldPrice && <del>฿{product.oldPrice}</del>} <strong>฿{product.price}</strong> · สต๊อก {product.stock ?? 0}{product.discountPercent ? ` · ลด ${product.discountPercent}%` : ""}</span></div>
        <span className={(product.stock ?? 0) <= 5 ? "low-stock-pill" : "normal-stock-pill"}>{(product.stock ?? 0) <= 5 ? "สต๊อกต่ำ" : "มีสินค้า"}</span>
        <button className="dots-button" aria-label={`แก้ไข ${product.title}`} onClick={() => beginEdit(product)}><Pencil size={16} /></button>
        <button className="delete-product-button" aria-label={`ลบ ${product.title}`} onClick={() => deleteProduct(product)}><Trash2 size={16} /></button>
      </article>)}</div> : <div className="empty-state">ไม่พบสินค้าในรายการ</div>}
    </section>

    <AnimatePresence>
      {draft && <motion.div className="product-editor-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(null); }}>
        <motion.form className="product-editor-modal" onSubmit={saveProduct} initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}>
          <header><div><span className="section-eyebrow">BLUEARC CATALOG · DEMO</span><h2>{draft.id ? "แก้ไขสินค้า" : "เพิ่มสินค้าใหม่"}</h2></div><button type="button" className="icon-button" onClick={() => setDraft(null)} aria-label="ปิด"><X size={18} /></button></header>
          <div className="product-editor-fields">
            <label>ชื่อสินค้า<input required value={draft.title} onChange={(event) => setField("title", event.target.value)} /></label>
            <label>รายละเอียดแพ็ก/สินค้า<input value={draft.type} onChange={(event) => setField("type", event.target.value)} /></label>
            <div className="editor-field-row"><label>หมวดหมู่<select value={draft.category} onChange={(event) => setField("category", event.target.value)}>{store.categories.map((category) => <option key={category}>{category}</option>)}</select></label><label>รหัสย่อ<input value={draft.shortName} onChange={(event) => setField("shortName", event.target.value)} /></label></div>
            <div className="editor-field-row"><label>ราคาปกติ (บาท)<input type="number" min="1" step="1" value={draft.regularPrice} onChange={(event) => setField("regularPrice", Number(event.target.value))} /></label><label>ป้ายลดราคา (%)<input type="number" min="0" max="90" value={draft.discountPercent} onChange={(event) => setField("discountPercent", Number(event.target.value))} /></label><label>สต๊อก<input type="number" min="0" step="1" value={draft.stock ?? 0} onChange={(event) => setField("stock", Number(event.target.value))} /></label></div>
            <div className="editor-price-preview">ราคาหน้าร้าน: <b>฿{Math.round((Number(draft.regularPrice) || 0) * (100 - Math.min(90, Math.max(0, Number(draft.discountPercent) || 0))) / 100)}</b>{draft.discountPercent > 0 && <span>แสดงป้ายลด {draft.discountPercent}%</span>}</div>
            <label>ข้อความป้ายบนสินค้า<input value={draft.badge ?? ""} onChange={(event) => setField("badge", event.target.value)} placeholder="เช่น ขายดี / โปรพิเศษ" /></label>
            <div className="editor-field-row"><label>สีภาพประกอบ<select value={draft.tone} onChange={(event) => setField("tone", event.target.value as ProductTone)}>{tones.map((tone) => <option value={tone} key={tone}>{toneLabels[tone]}</option>)}</select></label><label>ความเร็วจัดส่ง<input value={draft.deliverySpeed} onChange={(event) => setField("deliverySpeed", event.target.value)} /></label></div>
            <label>URL ภาพสินค้า<input value={draft.imageUrl?.startsWith("data:") ? "" : draft.imageUrl ?? ""} onChange={(event) => setField("imageUrl", event.target.value)} placeholder="https://... (หรือเลือกไฟล์ด้านล่าง)" /></label>
            <div className="image-upload-row"><label className="image-upload-button"><ImagePlus size={16} /> อัปโหลดภาพ<input type="file" accept="image/*" onChange={handleImageFile} /></label>{draft.imageUrl && <button type="button" className="text-link" onClick={() => setField("imageUrl", undefined)}>เอาภาพออก</button>}<span>ไฟล์จะย่อและเก็บใน browser นี้</span></div>
            <label className="uid-requirement"><input type="checkbox" checked={draft.requiresUid} onChange={(event) => setField("requiresUid", event.target.checked)} /> ต้องใช้ UID/บัญชีผู้เล่นตอนสั่งซื้อ</label>
          </div>
          <footer><button type="button" className="admin-date-btn" onClick={() => setDraft(null)}>ยกเลิก</button><button className="game-settings-save" type="submit"><PackagePlus size={15} /> บันทึกสินค้า</button></footer>
        </motion.form>
      </motion.div>}
    </AnimatePresence>
  </div>;
}
