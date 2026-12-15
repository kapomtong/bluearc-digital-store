import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Bot,
  Check,
  History,
  LoaderCircle,
  RotateCcw,
  Save,
  Send,
  Settings2,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  bluearcApi,
  type AiActionLog,
  type AiAssistantConfigView,
  type AiSnapshotSummary,
} from "@/lib/bluearc-api";

interface PendingAiConfirmation {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  status?: "pending" | "confirmed" | "cancelled";
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  actionsTaken?: AiActionLog[];
  pendingConfirmations?: PendingAiConfirmation[];
  snapshot?: AiSnapshotSummary | null;
}

const quickPrompts = [
  "สรุปภาพรวมร้าน สินค้าทั้งหมด และรายการที่สต็อกใกล้หมดให้หน่อย",
  "สร้างหมวดหมู่และสินค้าตัวอย่างใหม่ 1 ชิ้น พร้อมสต็อกอัตโนมัติ 3 บรรทัด",
  "สร้างโค้ดส่วนลด 15% ชื่อ SALE15 ใช้ได้ 50 ครั้ง",
  "ปรับข้อความวิ่งด้านบนร้านให้ดูน่าสนใจและเปิดเอฟเฟกต์ particle",
];

function formatTime(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
}

export function AiAssistantPanel({
  onStoreMutated,
  notify,
}: {
  onStoreMutated: () => void;
  notify: (msg: string, error?: boolean) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: "สวัสดีครับ! ผมคือผู้ช่วย AI ประจำร้าน BlueArc สามารถสั่งให้ช่วยสร้าง/แก้ไขสินค้า ใส่รูปภาพ จัดการหมวดหมู่ เติมสต็อก แต่งธีม สร้างโค้ดส่วนลด ตั้งค่ามินิเกม หรือดูแลสมาชิกได้ทันที และก่อนแก้ข้อมูลทุกครั้งระบบจะบันทึกจุดย้อนเวลาให้อัตโนมัติครับ",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [rollingId, setRollingId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<AiSnapshotSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  const [config, setConfig] = useState<AiAssistantConfigView>({
    model: "deepseek-v4.1-flash",
    baseUrl: "https://api.maxplus-ai.cc/chinese-specials-premium/v1/chat/completions",
    hasCustomKey: false,
  });
  const [cfgModel, setCfgModel] = useState("deepseek-v4.1-flash");
  const [cfgUrl, setCfgUrl] = useState("https://api.maxplus-ai.cc/chinese-specials-premium/v1/chat/completions");
  const [cfgKey, setCfgKey] = useState("");
  const [cfgSaving, setCfgSaving] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  const loadState = async () => {
    try {
      const res = await bluearcApi.admin.aiState();
      setConfig(res.config);
      setCfgModel(res.config.model);
      setCfgUrl(res.config.baseUrl);
      setSnapshots(res.snapshots || []);
    } catch {
      undefined;
    }
  };

  useEffect(() => {
    void loadState();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", content: clean };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);

    try {
      const apiMessages = nextHistory
        .filter((m) => m.id !== "welcome")
        .map((m) => ({ role: m.role, content: m.content }));
      const res = await bluearcApi.admin.aiChat(apiMessages);
      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: res.reply,
        actionsTaken: res.actionsTaken || [],
        pendingConfirmations: (res.pendingConfirmations || []).map((c) => ({ ...c, status: "pending" })),
        snapshot: res.snapshot || null,
      };
      setMessages((prev) => [...prev, botMsg]);
      if (res.snapshot) {
        setSnapshots((prev) => [res.snapshot!, ...prev].slice(0, 20));
        onStoreMutated();
      } else if (res.actionsTaken?.some((a) => a.mutated)) {
        onStoreMutated();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "ผู้ช่วย AI ไม่สามารถตอบกลับได้";
      notify(msg, true);
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "assistant", content: `ขออภัย เกิดข้อผิดพลาด: ${msg}` },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleConfirmAction = async (msgId: string, conf: PendingAiConfirmation, approve: boolean) => {
    if (!approve) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                pendingConfirmations: m.pendingConfirmations?.map((c) =>
                  c.id === conf.id ? { ...c, status: "cancelled" } : c
                ),
              }
            : m
        )
      );
      notify("ยกเลิกคำสั่งที่รอดำเนินการแล้ว");
      return;
    }
    try {
      const res = await bluearcApi.admin.aiConfirm(conf.tool, conf.args);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionsTaken: [...(m.actionsTaken || []), ...(res.actionsTaken || [])],
                pendingConfirmations: m.pendingConfirmations?.map((c) =>
                  c.id === conf.id ? { ...c, status: "confirmed" } : c
                ),
                snapshot: res.snapshot || m.snapshot,
              }
            : m
        )
      );
      if (res.snapshot) setSnapshots((prev) => [res.snapshot!, ...prev].slice(0, 20));
      onStoreMutated();
      notify(`ยืนยันดำเนินการ: ${conf.summary}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "ยืนยันคำสั่งไม่สำเร็จ", true);
    }
  };

  const handleCreateSnapshot = async () => {
    try {
      const res = await bluearcApi.admin.aiCreateSnapshot("จุดบันทึกด้วยตนเอง");
      setSnapshots((prev) => [res.snapshot, ...prev].slice(0, 20));
      notify("บันทึกจุดย้อนเวลาเรียบร้อยแล้ว");
    } catch (err) {
      notify(err instanceof Error ? err.message : "บันทึกจุดย้อนเวลาไม่สำเร็จ", true);
    }
  };

  const handleRollback = async (snapshotId: string, label?: string) => {
    if (rollingId) return;
    setRollingId(snapshotId);
    try {
      const res = await bluearcApi.admin.aiRollback(snapshotId);
      setSnapshots(res.snapshots || []);
      onStoreMutated();
      notify(`ย้อนเวลากลับไปยัง "${label || res.restoredSummary}" เรียบร้อยแล้ว`);
      setMessages((prev) => [
        ...prev,
        {
          id: `rb-${Date.now()}`,
          role: "assistant",
          content: `ย้อนเวลากลับไปยังจุดบันทึก "${label || res.restoredSummary}" เรียบร้อยแล้ว ข้อมูลร้าน สินค้า หมวดหมู่ สต็อก และธีมถูกกู้คืนกลับมาแล้วครับ`,
        },
      ]);
    } catch (err) {
      notify(err instanceof Error ? err.message : "ย้อนเวลาไม่สำเร็จ", true);
    } finally {
      setRollingId(null);
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setCfgSaving(true);
    try {
      const res = await bluearcApi.admin.aiSaveConfig({
        model: cfgModel.trim(),
        baseUrl: cfgUrl.trim(),
        ...(cfgKey.trim() ? { apiKey: cfgKey.trim() } : {}),
      });
      setConfig(res.config);
      setCfgKey("");
      setShowConfig(false);
      notify("บันทึกการตั้งค่าผู้ช่วย AI แล้ว");
    } catch (err) {
      notify(err instanceof Error ? err.message : "บันทึกการตั้งค่าไม่สำเร็จ", true);
    } finally {
      setCfgSaving(false);
    }
  };

  return (
    <div className="ba-extra-stack">
      <section className="admin-card ba-ai-shell">
        <div className="ba-ai-topbar">
          <div className="ba-ai-title">
            <span className="ba-ai-avatar"><Bot size={20} /></span>
            <div>
              <h2>ผู้ช่วย AI จัดการร้าน <span className="ba-ai-model-pill">{config.model}</span></h2>
              <p>สั่งงานด้วยภาษาไทยได้ทุกอย่าง พร้อมระบบย้อนเวลาอัตโนมัติก่อนแก้ไขข้อมูล</p>
            </div>
          </div>

          <div className="ba-ai-top-actions">
            <button type="button" className="admin-date-btn" onClick={() => void handleCreateSnapshot()}>
              <Save size={14} /> บันทึกจุดย้อนเวลา
            </button>
            <button type="button" className="admin-date-btn" onClick={() => setShowHistory((v) => !v)}>
              <History size={14} /> ย้อนเวลา ({snapshots.length})
            </button>
            <button type="button" className="admin-date-btn" onClick={() => setShowConfig((v) => !v)}>
              <Settings2 size={14} /> ตั้งค่า AI
            </button>
          </div>
        </div>

        {showConfig && (
          <form className="ba-ai-config-box" onSubmit={(e) => void handleSaveConfig(e)}>
            <div className="ba-ai-model-presets">
              {["deepseek-v4.1-flash", "glm-5.3-flash", "qwen3.8-flash", "deepseek-v4-pro-0813"].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`ba-ai-model-preset-btn ${cfgModel === m ? "is-active" : ""}`}
                  onClick={() => setCfgModel(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            <label>
              <span>โมเดล (Model)</span>
              <input value={cfgModel} onChange={(e) => setCfgModel(e.target.value)} placeholder="deepseek-v4.1-flash" />
            </label>
            <label>
              <span>API Endpoint (Chat Completions)</span>
              <input value={cfgUrl} onChange={(e) => setCfgUrl(e.target.value)} placeholder="https://api.maxplus-ai.cc/chinese-specials-premium/v1/chat/completions" />
            </label>
            <label>
              <span>API Key ใหม่ (เว้นว่างไว้ถ้าใช้คีย์เดิม)</span>
              <input type="password" value={cfgKey} onChange={(e) => setCfgKey(e.target.value)} placeholder={config.hasCustomKey ? "ตั้งค่าคีย์กำหนดเองไว้แล้ว" : "ใช้คีย์เริ่มต้นของระบบ"} />
            </label>
            <div className="ba-mg-actions">
              <button type="submit" className="game-settings-save" disabled={cfgSaving}>
                {cfgSaving ? <LoaderCircle size={14} className="ba-spin" /> : <Check size={14} />} บันทึกการตั้งค่า AI
              </button>
            </div>
          </form>
        )}

        {showHistory && (
          <div className="ba-ai-history-box">
            <div className="ba-ai-history-head">
              <strong><History size={15} /> ประวัติจุดย้อนเวลา (Time-Travel Snapshots)</strong>
              <span>เลือกจุดที่ต้องการเพื่อกู้คืนสินค้า หมวดหมู่ สต็อก ธีม และโค้ดทั้งหมด</span>
            </div>
            {snapshots.length === 0 ? (
              <p className="ba-ai-empty">ยังไม่มีจุดย้อนเวลา — ระบบจะสร้างให้อัตโนมัติทันทีเมื่อ AI มีการแก้ไขข้อมูลร้าน</p>
            ) : (
              <div className="ba-ai-snapshot-list">
                {snapshots.map((snap) => (
                  <div className="ba-ai-snapshot-row" key={snap.id}>
                    <div>
                      <b>{snap.summary}</b>
                      <small>{formatTime(snap.createdAt)} · สินค้า {snap.productCount ?? "-"} ชิ้น · หมวด {snap.categoryCount ?? "-"} หมวด</small>
                    </div>
                    <button
                      type="button"
                      className="ba-ai-rollback-btn"
                      disabled={rollingId !== null}
                      onClick={() => void handleRollback(snap.id, snap.summary)}
                    >
                      {rollingId === snap.id ? <LoaderCircle size={14} className="ba-spin" /> : <RotateCcw size={14} />} ย้อนเวลากลับจุดนี้
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="ba-ai-quick-row">
          {quickPrompts.map((q) => (
            <button key={q} type="button" className="ba-ai-quick-chip" disabled={busy} onClick={() => void sendMessage(q)}>
              <Sparkles size={12} /> {q}
            </button>
          ))}
        </div>

        <div className="ba-ai-chat-stream" ref={scrollRef}>
          {messages.map((msg) => (
            <div className={`ba-ai-msg ${msg.role === "user" ? "is-user" : "is-bot"}`} key={msg.id}>
              <div className="ba-ai-bubble">
                <p>{msg.content}</p>
                {msg.actionsTaken && msg.actionsTaken.length > 0 && (
                  <div className="ba-ai-actions-list">
                    {msg.actionsTaken.map((act, idx) => (
                      <span className={`ba-ai-action-chip ${act.mutated ? "is-mutated" : ""}`} key={idx}>
                        <Wrench size={11} /> {act.summary}
                      </span>
                    ))}
                  </div>
                )}
                {msg.snapshot && (
                  <div className="ba-ai-inline-rollback">
                    <span>บันทึกจุดย้อนเวลาก่อนแก้ไขแล้ว</span>
                    <button
                      type="button"
                      className="ba-ai-rollback-btn"
                      disabled={rollingId !== null}
                      onClick={() => void handleRollback(msg.snapshot!.id, msg.snapshot!.summary)}
                    >
                      {rollingId === msg.snapshot.id ? <LoaderCircle size={13} className="ba-spin" /> : <RotateCcw size={13} />} ย้อนเวลากลับก่อนคำสั่งนี้
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="ba-ai-msg is-bot">
              <div className="ba-ai-bubble is-thinking">
                <LoaderCircle size={15} className="ba-spin" /> <span>ผู้ช่วย AI กำลังตรวจสอบและดำเนินการในร้าน…</span>
              </div>
            </div>
          )}
        </div>

        <form className="ba-ai-input-bar" onSubmit={handleSubmit}>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="พิมพ์คำสั่งให้ผู้ช่วย AI เช่น สร้างสินค้าใหม่, เพิ่มสต็อก, เปลี่ยนธีม, สร้างโค้ดส่วนลด..."
            disabled={busy}
          />
          <button type="submit" className="game-settings-save" disabled={busy || !input.trim()}>
            {busy ? <LoaderCircle size={15} className="ba-spin" /> : <Send size={15} />} ส่งคำสั่ง
          </button>
        </form>
      </section>
    </div>
  );
}
