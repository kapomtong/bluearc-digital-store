import { useEffect, useState } from "react";
import { Check, RotateCcw, ShieldCheck } from "lucide-react";
import { defaultMiniGameSettings, type MiniGameSettings } from "@/lib/demo-store";

const wheelLabels = ["เครดิต +฿50", "สติกเกอร์", "เครดิต +฿20", "แต้มสะสม", "แจ็กพอต +฿100", "กรอบโปรไฟล์", "เครดิต +฿15", "ลองใหม่"];

function PercentInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <label className="game-odds-field"><span>{label}</span><span className="game-odds-input"><input type="number" min="0" max="100" value={value} onChange={(event) => onChange(Number(event.target.value))} /><b>%</b></span></label>;
}

export function MiniGameSettingsPanel({ settings, onSave, notify }: { settings: MiniGameSettings; onSave: (settings: MiniGameSettings) => void; notify: (message: string) => void }) {
  const [draft, setDraft] = useState<MiniGameSettings>(settings);
  useEffect(() => setDraft(settings), [settings]);
  const wheelSum = draft.wheelOdds.reduce((sum, value) => sum + value, 0);
  const chestSum = draft.chestCashPercent + draft.chestSaltPercent + draft.chestRetryPercent;
  const rpsSum = draft.rpsWinPercent + draft.rpsDrawPercent + draft.rpsLosePercent;
  const oddsValues = [...draft.wheelOdds, draft.coinWinPercent, draft.chestCashPercent, draft.chestSaltPercent, draft.chestRetryPercent, draft.rpsWinPercent, draft.rpsDrawPercent, draft.rpsLosePercent];
  const allOddsInRange = oddsValues.every((value) => Number.isFinite(value) && value >= 0 && value <= 100);
  const valid = draft.wheelOdds.length === 8 && allOddsInRange && wheelSum === 100 && chestSum === 100 && rpsSum === 100 && Number.isFinite(draft.chestPrizeMin) && Number.isFinite(draft.chestPrizeMax) && draft.chestPrizeMin >= 0 && draft.chestPrizeMax >= draft.chestPrizeMin;
  const update = (values: Partial<MiniGameSettings>) => setDraft((previous) => ({ ...previous, ...values }));

  const save = () => {
    if (!valid) {
      notify("ตรวจยอดเปอร์เซ็นต์ให้แต่ละเกมรวมเท่ากับ 100% ก่อนบันทึก");
      return;
    }
    onSave(draft);
    notify("บันทึกเปอร์เซ็นต์เกมลง DEMO ในเบราว์เซอร์นี้แล้ว");
  };

  return <div className="game-settings-layout">
    <section className="admin-card game-settings-card">
      <div className="admin-card-heading"><div><h2>01 · วงล้อนำโชค</h2><p>กำหนดโอกาสของแต่ละช่อง ผลรวมต้องเท่ากับ 100%</p></div><span className={wheelSum === 100 ? "odds-total valid" : "odds-total invalid"}>{wheelSum}%</span></div>
      <div className="game-odds-grid">{wheelLabels.map((label, index) => <PercentInput key={label} label={label} value={draft.wheelOdds[index]} onChange={(value) => update({ wheelOdds: draft.wheelOdds.map((item, i) => i === index ? value : item) })} />)}</div>
    </section>
    <section className="admin-card game-settings-card">
      <div className="admin-card-heading"><div><h2>02 · โยนเหรียญ</h2><p>เปอร์เซ็นต์ที่ทายถูก ไม่ขึ้นกับการเลือกหัวหรือก้อย</p></div></div>
      <div className="game-odds-grid single-odds"><PercentInput label="โอกาสทายถูก" value={draft.coinWinPercent} onChange={(value) => update({ coinWinPercent: value })} /></div>
    </section>
    <section className="admin-card game-settings-card">
      <div className="admin-card-heading"><div><h2>03 · หีบเสี่ยงเกลือ 9 ใบ</h2><p>สัดส่วนผลต่อหีบหนึ่งใบ · ผลรวมต้องเท่ากับ 100%</p></div><span className={chestSum === 100 ? "odds-total valid" : "odds-total invalid"}>{chestSum}%</span></div>
      <div className="game-odds-grid"><PercentInput label="ได้เงิน" value={draft.chestCashPercent} onChange={(value) => update({ chestCashPercent: value })} /><PercentInput label="เกลือ (เสียยอดสะสม)" value={draft.chestSaltPercent} onChange={(value) => update({ chestSaltPercent: value })} /><PercentInput label="ลองใหม่" value={draft.chestRetryPercent} onChange={(value) => update({ chestRetryPercent: value })} /></div>
      <div className="game-prize-range"><label>เครดิตต่อหีบ · ต่ำสุด<input type="number" min="0" value={draft.chestPrizeMin} onChange={(event) => update({ chestPrizeMin: Number(event.target.value) })} /></label><label>สูงสุด<input type="number" min="0" value={draft.chestPrizeMax} onChange={(event) => update({ chestPrizeMax: Number(event.target.value) })} /></label></div>
    </section>
    <section className="admin-card game-settings-card">
      <div className="admin-card-heading"><div><h2>04 · เป่ายิ้งฉุบ</h2><p>โอกาสชนะ เสมอ และแพ้ · ผลรวมต้องเท่ากับ 100%</p></div><span className={rpsSum === 100 ? "odds-total valid" : "odds-total invalid"}>{rpsSum}%</span></div>
      <div className="game-odds-grid"><PercentInput label="ชนะ" value={draft.rpsWinPercent} onChange={(value) => update({ rpsWinPercent: value })} /><PercentInput label="เสมอ" value={draft.rpsDrawPercent} onChange={(value) => update({ rpsDrawPercent: value })} /><PercentInput label="แพ้" value={draft.rpsLosePercent} onChange={(value) => update({ rpsLosePercent: value })} /></div>
    </section>
    <div className="game-settings-footer"><span><ShieldCheck size={16} /> DEMO เท่านั้น · ไม่ใช่โอกาสรางวัลเงินจริงหรือระบบสุ่มฝั่งเซิร์ฟเวอร์</span><div><button className="admin-export-btn" onClick={() => { setDraft(defaultMiniGameSettings); notify("คืนค่า odds ตัวอย่างแล้ว กดบันทึกเพื่อใช้ค่าใหม่นี้"); }}><RotateCcw size={14} /> ค่าเริ่มต้น</button><button className="game-settings-save" disabled={!valid} onClick={save}><Check size={15} /> บันทึกการตั้งค่า</button></div></div>
  </div>;
}
