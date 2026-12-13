import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ImageCropper, type ImageCropperPreset, type ImageCropperResult } from "@/components/admin/ImageCropper";
import { ProductArtwork } from "@/components/ProductArtwork";
import { bluearcApi, type BlueArcCategory, type BlueArcProduct } from "@/lib/bluearc-api";
import { BlueArcApiError } from "@/lib/bluearc-api";
import type { ProductTone } from "@/types/store";
import { AlertCircle, Check, ImagePlus, LoaderCircle, Package, PackagePlus, Pencil, Plus, Trash2, X } from "lucide-react";

const tones: ProductTone[] = ["mint", "coral", "amber", "blue", "lavender", "sand"];
const toneLabels: Record<ProductTone, string> = { mint: "มิ้นต์", coral: "คอรัล", amber: "อำพัน", blue: "ฟ้า", lavender: "ม่วง", sand: "ทราย" };
const productTypes: { value: BlueArcProduct["productType"]; label: string }[] = [
  { value: "digital", label: "ดิจิทัล (รองรับการขาย)" }, { value: "game_topup", label: "เติมเกม (ยังไม่มี provider)" },
  { value: "wallet", label: "Wallet (ยังไม่มี fulfillment)" }, { value: "angpao", label: "อั่งเปา (ยังไม่มี provider)" },
  { value: "mini_game", label: "มินิเกม (ยังไม่มีระบบ server)" },
];

type ProductDraft = Omit<BlueArcProduct, "id"> & { id?: string; price: number; oldPrice: number | null; stock: number | null };
type CategoryDraft = { id?: string; name: string; slug: string; description: string; bannerUrl: string; sortOrder: number; isActive: boolean };
type CropTask = { file: File; preset: ImageCropperPreset; target: "product" | "category" };
const messageOf = (cause: unknown) => cause instanceof Error ? cause.message : "เกิดข้อผิดพลาด กรุณาลองอีกครั้ง";
const money = (value: number) => `฿${Number(value).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function productDraft(product?: BlueArcProduct): ProductDraft {
  if (product) return { ...product, oldPrice: product.oldPrice ?? null, stock: product.stock ?? 0 };
  return { sku: "", title: "", shortName: "", type: "", categoryId: null, category: "", price: 0, oldPrice: null, stock: 0, stockMode: "tracked", imageUrl: "", tone: "blue", icon: "◆", badge: "", sold: "0", rating: "ใหม่", deliverySpeed: "รอดำเนินการ", description: "", highlights: [], requiresUid: false, productType: "digital", isFeatured: false, isActive: true, sortOrder: 0 };
}
function createCategoryDraft(category?: BlueArcCategory): CategoryDraft {
  return category ? { id: category.id, name: category.name, slug: category.slug, description: category.description ?? "", bannerUrl: category.bannerUrl ?? "", sortOrder: category.sortOrder, isActive: category.isActive !== false } : { name: "", slug: "", description: "", bannerUrl: "", sortOrder: 0, isActive: true };
}

export function ProductManager({ notify }: { notify: (message: string, isError?: boolean) => void }) {
  const [products, setProducts] = useState<BlueArcProduct[]>([]);
  const [categories, setCategories] = useState<BlueArcCategory[]>([]);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft | null>(null);
  const [cropTask, setCropTask] = useState<CropTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try {
      const [nextProducts, nextCategories] = await Promise.all([bluearcApi.admin.products(), bluearcApi.admin.categories()]);
      setProducts(nextProducts); setCategories(nextCategories);
    } catch (cause) { setError(messageOf(cause)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const filteredProducts = useMemo(() => products.filter((product) => `${product.title} ${product.sku} ${product.category} ${product.productType}`.toLowerCase().includes(query.toLowerCase())), [products, query]);
  const updateDraft = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => setDraft((current) => current ? { ...current, [key]: value } : current);
  const updateCategoryDraft = <K extends keyof CategoryDraft>(key: K, value: CategoryDraft[K]) => setCategoryDraft((current) => current ? { ...current, [key]: value } : current);

  const saveProduct = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const title = draft.title.trim();
    if (!title || !draft.sku.trim() || !Number.isFinite(draft.price) || draft.price <= 0) { notify("กรอกชื่อสินค้า SKU และราคาขายให้ครบถ้วน", true); return; }
    if (draft.oldPrice !== null && (!Number.isFinite(draft.oldPrice) || draft.oldPrice <= draft.price)) { notify("ราคาเดิมต้องสูงกว่าราคาขาย", true); return; }
    if (draft.stockMode === "tracked" && (!Number.isInteger(draft.stock) || Number(draft.stock) < 0)) { notify("กรอกจำนวนสต็อกให้ถูกต้อง", true); return; }
    if (!categories.length || !draft.categoryId) { notify("เลือกหมวดหมู่จากรายการจริงก่อนบันทึกสินค้า", true); return; }
    setBusy(true);
    try {
      const payload: Partial<BlueArcProduct> & Record<string, unknown> = {
        ...(draft.id ? { id: draft.id } : {}), sku: draft.sku.trim(), title, shortName: draft.shortName.trim() || title.slice(0, 8).toUpperCase(),
        type: draft.type.trim(), categoryId: draft.categoryId, price: Number(draft.price), oldPrice: draft.oldPrice == null || draft.oldPrice === 0 ? null : Number(draft.oldPrice),
        stock: draft.stockMode === "tracked" ? Number(draft.stock) : null, stockMode: draft.stockMode, imageUrl: draft.imageUrl?.trim() || null,
        tone: draft.tone, icon: draft.icon, badge: draft.badge?.trim() || null, sold: draft.sold, rating: draft.rating,
        deliverySpeed: draft.deliverySpeed, description: draft.description.trim(), highlights: draft.highlights, requiresUid: draft.requiresUid,
        uidLabel: draft.uidLabel ?? null, serverLabel: draft.serverLabel ?? null, productType: draft.productType,
        isFeatured: draft.isFeatured, isActive: draft.productType === "digital" && draft.isActive, sortOrder: draft.sortOrder ?? 0,
      };
      const saved = await bluearcApi.admin.saveProduct(payload);
      setProducts((current) => current.some((product) => product.id === saved.id) ? current.map((product) => product.id === saved.id ? saved : product) : [saved, ...current]);
      setDraft(null);
      notify(draft.productType === "digital" ? `บันทึกสินค้า ${saved.title} ในระบบแล้ว` : `บันทึกสินค้า ${saved.title} แล้ว แต่ปิดการขายไว้จนกว่าจะมี provider`);
    } catch (cause) { notify(messageOf(cause), true); }
    finally { setBusy(false); }
  };

  const deleteProduct = async (product: BlueArcProduct) => {
    if (!window.confirm(`ยืนยันลบ/เก็บถาวรสินค้า “${product.title}” หรือไม่? ประวัติคำสั่งซื้อเดิมจะไม่ถูกลบ`)) return;
    setBusy(true);
    try {
      const result = await bluearcApi.admin.deleteProduct(product.id);
      if (result.archived) notify(`เก็บสินค้า ${product.title} เป็น archive แล้ว เพื่อรักษาประวัติคำสั่งซื้อ`);
      else if (result.deleted) notify(`ลบสินค้า ${product.title} จากระบบแล้ว`);
      else { notify("API ไม่ได้ยืนยันการลบหรือเก็บถาวรสินค้า", true); return; }
      await load();
    } catch (cause) { notify(messageOf(cause), true); }
    finally { setBusy(false); }
  };

  const saveCategory = async (event: FormEvent) => {
    event.preventDefault();
    if (!categoryDraft?.name.trim()) { notify("กรอกชื่อหมวดหมู่ก่อนบันทึก", true); return; }
    setBusy(true);
    try {
      const payload: Partial<BlueArcCategory> & Record<string, unknown> = { ...(categoryDraft.id ? { id: categoryDraft.id } : {}), name: categoryDraft.name.trim(), slug: categoryDraft.slug.trim(), description: categoryDraft.description.trim(), bannerUrl: categoryDraft.bannerUrl.trim(), sortOrder: Number(categoryDraft.sortOrder) || 0, isActive: categoryDraft.isActive };
      const saved = await bluearcApi.admin.saveCategory(payload);
      setCategories((current) => current.some((item) => item.id === saved.id) ? current.map((item) => item.id === saved.id ? saved : item) : [...current, saved]);
      setCategoryDraft(null); notify(`บันทึกหมวดหมู่ ${saved.name} ในระบบแล้ว`);
    } catch (cause) { notify(messageOf(cause), true); }
    finally { setBusy(false); }
  };

  const deleteCategory = async (category: BlueArcCategory) => {
    if (!window.confirm(`ยืนยันลบหมวดหมู่ “${category.name}” หรือไม่?`)) return;
    setBusy(true);
    try {
      const result = await bluearcApi.admin.deleteCategory(category.id);
      if (!result.deleted) { notify("API ไม่ได้ยืนยันการลบหมวดหมู่", true); return; }
      setCategories((current) => current.filter((item) => item.id !== category.id));
      notify(`ลบหมวดหมู่ ${category.name} แล้ว`);
    } catch (cause) {
      const detail = cause instanceof BlueArcApiError && cause.code === "CATEGORY_HAS_PRODUCTS" ? "หมวดหมู่นี้ยังมีสินค้าอยู่ กรุณาย้ายสินค้าก่อน" : `เซิร์ฟเวอร์ปฏิเสธการลบหมวดหมู่ (ตรวจสอบสินค้าที่ใช้งานอยู่): ${messageOf(cause)}`;
      notify(detail, true);
    } finally { setBusy(false); }
  };

  const handleCropSave = async (result: ImageCropperResult) => {
    if (!cropTask || busy) return;
    setBusy(true);
    try {
      const id = cropTask.target === "product" ? (draft?.id || crypto.randomUUID()) : (categoryDraft?.id || crypto.randomUUID());
      const slot = `${cropTask.target}-${id}`;
      const uploaded = await bluearcApi.admin.uploadAsset({ slot, preset: cropTask.preset, dataUrl: result.dataUrl, dimensions: { width: result.width, height: result.height }, crop: result.crop });
      if (cropTask.target === "product") setDraft((current) => current ? { ...current, imageUrl: uploaded.asset.url } : current);
      else setCategoryDraft((current) => current ? { ...current, bannerUrl: uploaded.asset.url } : current);
      setCropTask(null); notify("อัปโหลดภาพที่ครอปแล้วไปยัง Supabase Storage สำเร็จ");
    } catch (cause) { notify(messageOf(cause), true); }
    finally { setBusy(false); }
  };

  return <div className="product-manager ba-product-manager">
    {error && <div className="ba-error-panel" role="alert"><AlertCircle size={16} /><span>{error}</span><button className="admin-date-btn" onClick={() => void load()} disabled={loading}>ลองใหม่</button></div>}
    <section className="admin-card category-manager-card"><div className="admin-card-heading"><div><h2>หมวดหมู่สินค้า</h2><p>หมวดหมู่และแบนเนอร์จาก Admin API</p></div><button className="admin-export-btn" onClick={() => setCategoryDraft(createCategoryDraft())} disabled={busy}><Plus size={14} /> เพิ่มหมวดหมู่</button></div>
      {loading ? <div className="ba-inline-busy"><LoaderCircle size={15} className="ba-spin" /> กำลังโหลดหมวดหมู่…</div> : error ? <div className="ba-inline-empty">โหลดข้อมูลไม่สำเร็จ</div> : categories.length ? <div className="ba-category-list">{categories.map((category) => <article className="ba-category-item" key={category.id}>{category.bannerUrl ? <img src={category.bannerUrl} alt="" /> : <span className="ba-category-placeholder"><ImagePlus size={16} /></span>}<div><b>{category.name}</b><small>{category.slug} · {category.isActive === false ? "ปิดใช้งาน" : "เปิดใช้งาน"}</small></div><button className="dots-button" aria-label={`แก้ไข ${category.name}`} onClick={() => setCategoryDraft(createCategoryDraft(category))} disabled={busy}><Pencil size={15} /></button><button className="delete-product-button" aria-label={`ลบ ${category.name}`} onClick={() => void deleteCategory(category)} disabled={busy}><Trash2 size={15} /></button></article>)}</div> : <div className="ba-inline-empty">ยังไม่มีหมวดหมู่จากระบบ</div>}
    </section>
    <section className="admin-card product-manager-card"><div className="product-manager-toolbar"><label className="admin-search"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาชื่อสินค้า SKU หรือหมวดหมู่…" /></label><button className="admin-export-btn" onClick={() => setDraft(productDraft())} disabled={busy}><PackagePlus size={15} /> เพิ่มสินค้า</button></div>
      {loading ? <div className="ba-inline-busy"><LoaderCircle size={15} className="ba-spin" /> กำลังโหลดสินค้าจากระบบ…</div> : error ? <div className="ba-inline-empty">โหลดข้อมูลไม่สำเร็จ</div> : filteredProducts.length ? <div className="editable-product-list">{filteredProducts.map((product) => <article className="editable-product-row" key={product.id}>
        <ProductArtwork productId={product.id} tone={product.tone} size="thumb" imageUrl={product.imageUrl ?? undefined} icon={product.icon} />
        <div className="editable-product-info"><b>{product.title}</b><small>{product.category || "ไม่มีหมวดหมู่"} · SKU {product.sku} · {product.productType}</small><span>{product.oldPrice && product.oldPrice > product.price && <del>{money(product.oldPrice)}</del>} <strong>{money(product.price)}</strong> · {product.stockMode === "unlimited" ? "สต็อกไม่จำกัด" : `สต็อก ${product.stock ?? 0}`}</span></div>
        <span className={product.productType !== "digital" || product.isActive === false ? "low-stock-pill" : "normal-stock-pill"}>{product.productType !== "digital" ? "ปิดขาย · รอ provider" : product.isActive === false ? "ปิดขาย" : "เปิดขาย"}</span>
        <button className="dots-button" aria-label={`แก้ไข ${product.title}`} onClick={() => setDraft(productDraft(product))} disabled={busy}><Pencil size={16} /></button>
        <button className="delete-product-button" aria-label={`ลบ ${product.title}`} onClick={() => void deleteProduct(product)} disabled={busy}><Trash2 size={16} /></button>
      </article>)}</div> : <div className="empty-state"><Package size={21} /><b>{products.length ? "ไม่พบสินค้าตามคำค้น" : "ยังไม่มีสินค้า"}</b><span>รายการสินค้าโหลดจาก Admin API เท่านั้น</span></div>}
    </section>

    {draft && <div className="product-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setDraft(null); }}><form className="product-editor-modal ba-product-editor" onSubmit={(event) => void saveProduct(event)}><header><div><span className="section-eyebrow">BLUEARC CATALOG</span><h2>{draft.id ? "แก้ไขสินค้า" : "เพิ่มสินค้าใหม่"}</h2></div><button type="button" className="icon-button" onClick={() => setDraft(null)} aria-label="ปิด" disabled={busy}><X size={18} /></button></header><div className="product-editor-fields">
      <label>ชื่อสินค้า<input required maxLength={180} value={draft.title} onChange={(event) => updateDraft("title", event.target.value)} /></label>
      <div className="editor-field-row"><label>SKU<input required value={draft.sku} onChange={(event) => updateDraft("sku", event.target.value)} maxLength={100} /></label><label>ประเภทสินค้า<select value={draft.productType} onChange={(event) => { const productType = event.target.value as BlueArcProduct["productType"]; setDraft((current) => current ? { ...current, productType, isActive: productType === "digital" ? current.isActive : false } : current); }}>{productTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label></div>
      <div className="editor-field-row"><label>หมวดหมู่<select required value={draft.categoryId ?? ""} onChange={(event) => { const categoryId = event.target.value || null; const category = categories.find((item) => item.id === categoryId); setDraft((current) => current ? { ...current, categoryId, category: category?.name ?? "" } : current); }}><option value="">เลือกหมวดหมู่…</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>ชื่อย่อ<input value={draft.shortName} onChange={(event) => updateDraft("shortName", event.target.value)} maxLength={32} /></label></div>
      <div className="editor-field-row"><label>ราคาขาย (บาท)<input type="number" min="0.01" max="10000000" step="0.01" required value={draft.price || ""} onChange={(event) => updateDraft("price", Number(event.target.value))} /></label><label>ราคาเดิม (ส่วนลด)<input type="number" min="0" max="10000000" step="0.01" value={draft.oldPrice ?? ""} onChange={(event) => updateDraft("oldPrice", event.target.value === "" ? null : Number(event.target.value))} placeholder="ไม่ใส่หากไม่มีส่วนลด" /></label></div>
      <div className="editor-field-row"><label>โหมดสต็อก<select value={draft.stockMode} onChange={(event) => updateDraft("stockMode", event.target.value as BlueArcProduct["stockMode"])}><option value="tracked">ติดตามจำนวน</option><option value="unlimited">ไม่จำกัด</option></select></label>{draft.stockMode === "tracked" && <label>จำนวนสต็อก<input type="number" min="0" step="1" value={draft.stock ?? 0} onChange={(event) => updateDraft("stock", Number(event.target.value))} /></label>}</div>
      <label>รายละเอียดแพ็ก/สินค้า<input value={draft.type} onChange={(event) => updateDraft("type", event.target.value)} maxLength={180} /></label>
      <label>รายละเอียด<input value={draft.description} onChange={(event) => updateDraft("description", event.target.value)} maxLength={5000} /></label>
      <label>ข้อความป้าย<input value={draft.badge ?? ""} onChange={(event) => updateDraft("badge", event.target.value)} placeholder="เช่น ป้ายโปรโมชัน (ถ้ามี)" maxLength={80} /></label>
      <div className="editor-field-row"><label>สีภาพประกอบ<select value={draft.tone} onChange={(event) => updateDraft("tone", event.target.value as ProductTone)}>{tones.map((tone) => <option value={tone} key={tone}>{toneLabels[tone]}</option>)}</select></label><label>ข้อความดำเนินการ (ไม่รับประกันเวลา)<input value={draft.deliverySpeed} onChange={(event) => updateDraft("deliverySpeed", event.target.value)} maxLength={100} /></label></div>
      <label>URL ภาพสินค้า<input value={draft.imageUrl ?? ""} onChange={(event) => updateDraft("imageUrl", event.target.value)} placeholder="URL ภาพที่จัดเก็บไว้" /></label>
      <div className="image-upload-row"><label className="image-upload-button"><ImagePlus size={16} /> เลือกและครอปภาพสินค้า<input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) setCropTask({ file, preset: "product", target: "product" }); event.target.value = ""; }} /></label>{draft.imageUrl && <button type="button" className="text-link" onClick={() => updateDraft("imageUrl", "")}>เอาภาพออก</button>}<span>จะบันทึกใน Supabase Storage</span></div>
      <label className="uid-requirement"><input type="checkbox" checked={draft.requiresUid} onChange={(event) => updateDraft("requiresUid", event.target.checked)} /> ต้องใช้ UID/บัญชีผู้เล่นตอนสั่งซื้อ</label>
      <label className="uid-requirement"><input type="checkbox" checked={draft.isFeatured} onChange={(event) => updateDraft("isFeatured", event.target.checked)} /> แสดงเป็นสินค้าแนะนำ</label>
      <label className="uid-requirement"><input type="checkbox" checked={draft.isActive === true && draft.productType === "digital"} disabled={draft.productType !== "digital"} onChange={(event) => updateDraft("isActive", event.target.checked)} /> เปิดขาย (เฉพาะสินค้าดิจิทัล; ประเภทอื่นปิดขายจนกว่าจะมี provider)</label>
    </div><footer><button type="button" className="admin-date-btn" onClick={() => setDraft(null)} disabled={busy}>ยกเลิก</button><button className="game-settings-save" type="submit" disabled={busy || !categories.length}>{busy ? <LoaderCircle size={15} className="ba-spin" /> : <PackagePlus size={15} />} บันทึกสินค้า</button></footer></form></div>}

    {categoryDraft && <div className="product-editor-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setCategoryDraft(null); }}><form className="product-editor-modal ba-category-editor" onSubmit={(event) => void saveCategory(event)}><header><div><span className="section-eyebrow">BLUEARC CATALOG</span><h2>{categoryDraft.id ? "แก้ไขหมวดหมู่" : "เพิ่มหมวดหมู่"}</h2></div><button type="button" className="icon-button" onClick={() => setCategoryDraft(null)} aria-label="ปิด" disabled={busy}><X size={18} /></button></header><div className="product-editor-fields"><label>ชื่อหมวดหมู่<input required maxLength={120} value={categoryDraft.name} onChange={(event) => updateCategoryDraft("name", event.target.value)} /></label><label>Slug<input value={categoryDraft.slug} onChange={(event) => updateCategoryDraft("slug", event.target.value)} placeholder="เว้นว่างเพื่อให้ระบบสร้าง" /></label><label>รายละเอียด<input value={categoryDraft.description} onChange={(event) => updateCategoryDraft("description", event.target.value)} maxLength={1000} /></label><label>URL แบนเนอร์<input value={categoryDraft.bannerUrl} onChange={(event) => updateCategoryDraft("bannerUrl", event.target.value)} /></label><div className="image-upload-row"><label className="image-upload-button"><ImagePlus size={16} /> เลือกและครอปแบนเนอร์<input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) setCropTask({ file, preset: "category_banner", target: "category" }); event.target.value = ""; }} /></label>{categoryDraft.bannerUrl && <button type="button" className="text-link" onClick={() => updateCategoryDraft("bannerUrl", "")}>เอาภาพออก</button>}<span>อัตราส่วน 164:45 · บันทึกใน Supabase Storage</span></div><label>ลำดับแสดงผล<input type="number" step="1" value={categoryDraft.sortOrder} onChange={(event) => updateCategoryDraft("sortOrder", Number(event.target.value))} /></label><label className="uid-requirement"><input type="checkbox" checked={categoryDraft.isActive} onChange={(event) => updateCategoryDraft("isActive", event.target.checked)} /> เปิดใช้งานหมวดหมู่</label></div><footer><button type="button" className="admin-date-btn" onClick={() => setCategoryDraft(null)} disabled={busy}>ยกเลิก</button><button className="game-settings-save" type="submit" disabled={busy}>{busy ? <LoaderCircle size={15} className="ba-spin" /> : <Check size={15} />} บันทึกหมวดหมู่</button></footer></form></div>}
    {cropTask && <ImageCropper file={cropTask.file} preset={cropTask.preset} onCancel={() => setCropTask(null)} onSave={(result) => void handleCropSave(result)} />}
    {busy && <div className="ba-global-busy" role="status"><LoaderCircle size={15} className="ba-spin" /> กำลังบันทึกการเปลี่ยนแปลง…</div>}
  </div>;
}
