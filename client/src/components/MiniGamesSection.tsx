import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Flame,
  Gift,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";
import { sound } from "@/lib/sound";
import type { MiniGameSettings } from "@/lib/demo-store";
import { cashOutChest, createChestBoard, pickWeightedIndex, rollCoinResult, rollRpsResult, type ChestOutcome } from "@/lib/game-odds";

interface MiniGamesSectionProps {
  onAddBonus: (amount: number, reason: string) => void;
  settings: MiniGameSettings;
}

type RpsChoice = "rock" | "paper" | "scissors";

const rpsChoices: { id: RpsChoice; label: string; icon: string }[] = [
  { id: "rock", label: "ค้อน", icon: "✊" },
  { id: "paper", label: "กระดาษ", icon: "✋" },
  { id: "scissors", label: "กรรไกร", icon: "✌️" },
];

const wheelSlices = [
  { label: "+฿50", reward: 50, detail: "โบนัสเครดิต +฿50 เข้า Wallet", color: "#0b6cb8", text: "#ffffff" },
  { label: "สติกเกอร์", reward: 0, detail: "สติกเกอร์ BlueArc สุดคูล", color: "#e6f6ff", text: "#0b4673" },
  { label: "+฿20", reward: 20, detail: "โบนัสเครดิต +฿20 เข้า Wallet", color: "#199be0", text: "#ffffff" },
  { label: "แต้ม +5", reward: 0, detail: "รับแต้มสะสม +5 คะแนน", color: "#f3f9ff", text: "#145382" },
  { label: "แจ็กพอต", reward: 100, detail: "แจ็กพอตใหญ่! รับเครดิต +฿100", color: "#f59e0b", text: "#ffffff" },
  { label: "กรอบโปรไฟล์", reward: 0, detail: "กรอบโปรไฟล์ Neon Blue", color: "#e6f6ff", text: "#0b4673" },
  { label: "+฿15", reward: 15, detail: "โบนัสเครดิต +฿15 เข้า Wallet", color: "#199be0", text: "#ffffff" },
  { label: "เกือบแล้ว!", reward: 0, detail: "เฉียดไปนิดเดียว ลองหมุนอีกรอบได้เลย", color: "#f3f9ff", text: "#145382" },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function slicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export function MiniGamesSection({ onAddBonus, settings }: MiniGamesSectionProps) {
  const configuredWheelOdds = settings.wheelOdds.length === wheelSlices.length
    ? settings.wheelOdds.map((value) => Math.max(0, Number.isFinite(value) ? value : 0))
    : wheelSlices.map(() => 1);
  const safeWheelOdds = configuredWheelOdds.some((value) => value > 0) ? configuredWheelOdds : wheelSlices.map(() => 1);
  const totalWheelWeight = safeWheelOdds.reduce((sum, value) => sum + value, 0);
  const wheelSegments = wheelSlices.map((slice, index) => {
    const start = safeWheelOdds.slice(0, index).reduce((sum, value) => sum + value, 0) / totalWheelWeight * 360;
    const end = start + safeWheelOdds[index] / totalWheelWeight * 360;
    return { ...slice, start, end, mid: (start + end) / 2 };
  });
  const [wheelAngle, setWheelAngle] = useState(0);
  const [wheelPhase, setWheelPhase] = useState<"idle" | "spinning" | "revealed">("idle");
  const [spinResult, setSpinResult] = useState<(typeof wheelSlices)[number] | null>(null);
  const [tickerFlick, setTickerFlick] = useState(false);

  const [coinPhase, setCoinPhase] = useState<"idle" | "flipping" | "revealed">("idle");
  const [coinChoice, setCoinChoice] = useState<"หัว" | "ก้อย" | "">("");
  const [coinLanded, setCoinLanded] = useState<"หัว" | "ก้อย">("หัว");
  const [coinWon, setCoinWon] = useState(false);
  const [coinStreak, setCoinStreak] = useState(0);

  const [chestPhase, setChestPhase] = useState<"idle" | "opening" | "revealed">("idle");
  const [chestBoard, setChestBoard] = useState<ChestOutcome[]>([]);
  const [openedChests, setOpenedChests] = useState<boolean[]>(Array(9).fill(false));
  const [chestRevealed, setChestRevealed] = useState<(ChestOutcome | null)[]>(Array(9).fill(null));
  const [chestIndex, setChestIndex] = useState<number | null>(null);
  const [chestPending, setChestPending] = useState(0);
  const [chestRoundDone, setChestRoundDone] = useState(false);
  const [chestMessage, setChestMessage] = useState("");

  const [rpsPhase, setRpsPhase] = useState<"idle" | "countdown" | "revealed">("idle");
  const [rpsBeat, setRpsBeat] = useState(0);
  const [rpsPlayerChoice, setRpsPlayerChoice] = useState<RpsChoice | "">("");
  const [rpsComputerChoice, setRpsComputerChoice] = useState<RpsChoice | "">("");
  const [rpsVerdict, setRpsVerdict] = useState<"win" | "draw" | "lose" | "">("");
  const [rpsMessage, setRpsMessage] = useState("");
  const [rpsScore, setRpsScore] = useState({ player: 0, bot: 0 });

  const [roundCount, setRoundCount] = useState(0);
  const [milestoneClaimed, setMilestoneClaimed] = useState(false);

  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const bumpRound = () => {
    setRoundCount((prev) => Math.min(5, prev + 1));
  };

  const playWheel = () => {
    if (wheelPhase === "spinning") return;
    setWheelPhase("spinning");
    setSpinResult(null);

    const sliceCount = wheelSlices.length;
    const sliceDeg = 360 / sliceCount;
    const winningIndex = pickWeightedIndex(safeWheelOdds);
    const startOfSlice = wheelSegments[winningIndex].start;
    const angleOfSlice = wheelSegments[winningIndex].end - startOfSlice;
    const centerOfSlice = startOfSlice + angleOfSlice / 2;
    const jitter = (Math.random() - 0.5) * Math.min(20, angleOfSlice * 0.4);
    const targetMod = (360 - ((centerOfSlice + jitter) % 360) + 360) % 360;
    const currentMod = ((wheelAngle % 360) + 360) % 360;
    const deltaToTarget = (targetMod - currentMod + 360) % 360;
    const extraSpins = 360 * (5 + Math.floor(Math.random() * 2));
    const nextAngle = wheelAngle + extraSpins + deltaToTarget;

    setWheelAngle(nextAngle);

    let lastTickStep = 0;
    const startTime = performance.now();
    const duration = 3800;

    const animateTicks = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3.2);
      const currentDeg = wheelAngle + (nextAngle - wheelAngle) * eased;
      const tickStep = Math.floor(currentDeg / sliceDeg);
      if (tickStep > lastTickStep) {
        lastTickStep = tickStep;
        sound.playTick();
        setTickerFlick(true);
        window.setTimeout(() => setTickerFlick(false), 75);
      }
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animateTicks);
      }
    };
    rafRef.current = requestAnimationFrame(animateTicks);

    const timer = window.setTimeout(() => {
      const wonSlice = wheelSlices[winningIndex];
      setSpinResult(wonSlice);
      setWheelPhase("revealed");
      bumpRound();
      if (wonSlice.reward > 0) {
        sound.playWin();
        onAddBonus(wonSlice.reward, `วงล้อนำโชค (${wonSlice.label})`);
      } else {
        sound.playClick();
      }
    }, duration + 80);
    timersRef.current.push(timer);
  };

  const flipCoin = (choice: "หัว" | "ก้อย") => {
    if (coinPhase === "flipping") return;
    setCoinChoice(choice);
    setCoinPhase("flipping");
    sound.playCoinFlip();

    const result: "หัว" | "ก้อย" = rollCoinResult(settings.coinWinPercent)
      ? choice
      : choice === "หัว" ? "ก้อย" : "หัว";

    const timer = window.setTimeout(() => {
      const isWin = result === choice;
      setCoinLanded(result);
      setCoinWon(isWin);
      setCoinPhase("revealed");
      bumpRound();
      if (isWin) {
        setCoinStreak((s) => s + 1);
        sound.playWin();
        onAddBonus(10, `ทายเหรียญ${result}ถูก!`);
      } else {
        setCoinStreak(0);
        sound.playLose();
      }
    }, 1500);
    timersRef.current.push(timer);
  };

  const startChestRound = () => {
    setChestBoard(createChestBoard(settings));
    setOpenedChests(Array(9).fill(false));
    setChestRevealed(Array(9).fill(null));
    setChestIndex(null);
    setChestPending(0);
    setChestRoundDone(false);
    setChestMessage("เลือกหีบใบแรกจากทั้งหมด 9 ใบ · รับเครดิตที่สะสมก่อนเปิดใบถัดไปได้");
    setChestPhase("idle");
    sound.playClick();
  };

  const openChest = (index: number) => {
    if (chestPhase === "opening" || chestRoundDone || openedChests[index] || chestBoard.length !== 9) return;
    setChestPhase("opening");
    setChestIndex(index);

    const rumble1 = window.setTimeout(() => sound.playChestRumble(), 150);
    const rumble2 = window.setTimeout(() => sound.playChestRumble(), 450);
    const rumble3 = window.setTimeout(() => sound.playChestRumble(), 750);
    timersRef.current.push(rumble1, rumble2, rumble3);

    const revealTimer = window.setTimeout(() => {
      const picked = chestBoard[index];
      const nextOpened = openedChests.map((opened, i) => i === index ? true : opened);
      const remaining = nextOpened.filter((opened) => !opened).length;
      const nextTotal = cashOutChest(chestPending, picked);
      setOpenedChests(nextOpened);
      setChestRevealed((previous) => previous.map((outcome, i) => i === index ? picked : outcome));
      setChestPhase("revealed");
      setChestPending(picked.kind === "salt" ? 0 : nextTotal);
      bumpRound();
      if (picked.kind === "salt") {
        setChestRoundDone(true);
        setChestMessage("เจอเกลือ! เครดิตที่สะสมในรอบนี้หายทั้งหมด · Wallet จริงไม่ถูกหัก");
        sound.playLose();
      } else if (remaining === 0) {
        setChestRoundDone(true);
        if (nextTotal > 0) onAddBonus(nextTotal, "เปิดหีบครบ 9 ใบโดยไม่เจอเกลือ");
        setChestPending(0);
        setChestMessage(nextTotal > 0 ? `ครบ 9 ใบ! ฝากเครดิตสะสม +฿${nextTotal} เข้า Wallet DEMO แล้ว` : "เปิดครบ 9 ใบแล้ว รอบนี้ไม่มีเครดิตสะสม");
        sound.playSuccess();
      } else if (picked.kind === "cash") {
        setChestMessage(`ได้เงิน +฿${picked.amount}! ยอดสะสม ฿${nextTotal} · เปิดต่อหรือฝากเครดิตตอนนี้ก็ได้`);
        sound.playWin();
      } else {
        setChestMessage(`ลองใหม่อีกครั้ง · ยอดสะสมยังอยู่ที่ ฿${nextTotal}`);
        sound.playClick();
      }
    }, 1450);
    timersRef.current.push(revealTimer);
  };

  const bankChestWinnings = () => {
    if (chestPending <= 0 || chestRoundDone) return;
    onAddBonus(chestPending, "ฝากเครดิตจากหีบปริศนา");
    setChestMessage(`ฝากเครดิตสะสม +฿${chestPending} เข้า Wallet DEMO แล้ว`);
    setChestPending(0);
    setChestRoundDone(true);
    sound.playSuccess();
  };

  const playRps = (choice: RpsChoice) => {
    if (rpsPhase === "countdown") return;
    setRpsPlayerChoice(choice);
    setRpsComputerChoice("");
    setRpsVerdict("");
    setRpsMessage("");
    setRpsBeat(1);
    setRpsPhase("countdown");
    sound.playTick();

    const t1 = window.setTimeout(() => {
      setRpsBeat(2);
      sound.playTick();
    }, 500);

    const t2 = window.setTimeout(() => {
      setRpsBeat(3);
      sound.playTick();
    }, 1000);

    const t3 = window.setTimeout(() => {
      const outcome = rollRpsResult(settings);
      const beats: Record<RpsChoice, RpsChoice> = { rock: "scissors", paper: "rock", scissors: "paper" };
      const losesTo: Record<RpsChoice, RpsChoice> = { rock: "paper", paper: "scissors", scissors: "rock" };
      const opponent = outcome === "draw" ? choice : outcome === "win" ? beats[choice] : losesTo[choice];
      const won = outcome === "win";
      const draw = outcome === "draw";

      setRpsComputerChoice(opponent);
      setRpsVerdict(draw ? "draw" : won ? "win" : "lose");
      setRpsPhase("revealed");
      bumpRound();

      if (draw) {
        setRpsMessage("ใจตรงกันเป๊ะ! เสมอกัน ลองใหม่อีกตา");
        sound.playClick();
      } else if (won) {
        setRpsScore((s) => ({ ...s, player: s.player + 1 }));
        setRpsMessage("เฉียบมาก! คุณอ่านทาง BlueBot ออก (+฿10)");
        sound.playWin();
        onAddBonus(10, "ชนะเป่ายิ้งฉุบ BlueBot");
      } else {
        setRpsScore((s) => ({ ...s, bot: s.bot + 1 }));
        setRpsMessage("BlueBot ดักทางได้รอบนี้ ขอแก้มือได้เลย!");
        sound.playLose();
      }
    }, 1500);

    timersRef.current.push(t1, t2, t3);
  };

  const claimMilestone = () => {
    if (roundCount < 5 || milestoneClaimed) return;
    setMilestoneClaimed(true);
    sound.playSuccess();
    onAddBonus(25, "โบนัสเล่นครบ 5 รอบ!");
  };

  const resetMilestone = () => {
    sound.playClick();
    setRoundCount(0);
    setMilestoneClaimed(false);
  };

  const beatLabels = ["", "เป่า...", "ยิ้ง...", "ฉุบ!"];

  return (
    <section className="inner-page">
      <div className="breadcrumb">
        หน้าร้าน <span>/</span> มินิเกมลุ้นรางวัล
      </div>
      <div className="page-title-row">
        <div>
          <span className="section-eyebrow">ARCADE PLAYGROUND</span>
          <h1>มินิเกมสนุก ๆ ลุ้นโบนัสร้าน</h1>
          <p>เล่นฟรีทุกวัน สะสมเครดิตโบนัสไว้ใช้เป็นส่วนลดในร้านได้เลย</p>
        </div>
        <div className="arcade-stats-pill">
          <Flame size={15} />
          <span>เล่นแล้ว {roundCount}/5 รอบ</span>
        </div>
      </div>

      <div className="minigame-grid">
        <article className="minigame-card wheel-card">
          <div className="minigame-card-top">
            <span className="mini-kicker">01 · LUCKY WHEEL</span>
            <span className="mini-tag hot">แจ็กพอต ฿100</span>
          </div>

          <div className="wheel-stage">
            <motion.div
              className="wheel-pointer"
              animate={{ rotate: tickerFlick ? -24 : 0 }}
              transition={{ type: "spring", stiffness: 500, damping: 18 }}
            >
              <svg width="26" height="30" viewBox="0 0 26 30">
                <path d="M13 29 L2 6 A11 11 0 0 1 24 6 Z" fill="#09182e" stroke="#ffffff" strokeWidth="2.2" />
                <circle cx="13" cy="9" r="3.5" fill="#38bdf8" />
              </svg>
            </motion.div>

            <div className={`wheel-outer-rim ${wheelPhase === "spinning" ? "rim-active" : ""}`}>
              {Array.from({ length: 12 }).map((_, idx) => (
                <span
                  key={idx}
                  className="wheel-bulb"
                  style={{
                    transform: `rotate(${idx * 30}deg) translateY(-88px)`,
                    animationDelay: `${idx * 0.08}s`,
                  }}
                />
              ))}

              <div
                className="wheel-rotor"
                style={{
                  transform: `rotate(${wheelAngle}deg)`,
                  transition:
                    wheelPhase === "spinning"
                      ? "transform 3.8s cubic-bezier(0.12, 0.82, 0.16, 1)"
                      : "none",
                }}
              >
                <svg viewBox="0 0 200 200" className="wheel-svg">
                  {wheelSegments.map((slice) => {
                    const { start, end, mid } = slice;
                    const labelPos = polarToCartesian(100, 100, 64, mid);
                    return (
                      <g key={slice.label}>
                        <path
                          d={slicePath(100, 100, 96, start, end)}
                          fill={slice.color}
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        />
                        <text
                          x={labelPos.x}
                          y={labelPos.y}
                          fill={slice.text}
                          fontSize="10.5"
                          fontWeight="800"
                          textAnchor="middle"
                          dominantBaseline="middle"
                          transform={`rotate(${mid}, ${labelPos.x}, ${labelPos.y})`}
                        >
                          {slice.label}
                        </text>
                      </g>
                    );
                  })}
                  <circle cx="100" cy="100" r="22" fill="#09182e" stroke="#ffffff" strokeWidth="3.5" />
                  <text x="100" y="101" textAnchor="middle" dominantBaseline="middle" fill="#7ce0ff" fontSize="10" fontWeight="900">
                    BA
                  </text>
                </svg>
              </div>
            </div>
          </div>

          <h2>วงล้อนำโชค</h2>
          <p>{wheelPhase === "spinning" ? "กำลังหมุน... ลุ้นกันว่าจะหยุดที่ช่องไหน!" : "หมุนวงล้อรับเครดิตโบนัสหรือไอเทมพิเศษ"}</p>

          <button
            className="game-play-button game-play-wheel"
            disabled={wheelPhase === "spinning"}
            onClick={playWheel}
          >
            {wheelPhase === "spinning" ? "วงล้อกำลังหมุน..." : "หมุนวงล้อเลย"} <ArrowRight size={16} />
          </button>

          <AnimatePresence>
            {spinResult && (
              <motion.div
                className={`game-result-banner ${spinResult.reward > 0 ? "win" : "neutral"}`}
                initial={{ opacity: 0, y: 8, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
              >
                <Sparkles size={15} />
                <span>{spinResult.detail}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </article>

        <article className="minigame-card coin-card">
          <div className="minigame-card-top">
            <span className="mini-kicker">02 · 3D COIN FLIP</span>
            {coinStreak > 0 ? (
              <span className="mini-tag streak">
                <Flame size={11} /> ชนะติดกัน {coinStreak}
              </span>
            ) : (
              <span className="mini-tag">ทายถูก +฿10</span>
            )}
          </div>

          <div className="coin-arena">
            <motion.div
              className="coin-3d-wrap"
              animate={
                coinPhase === "flipping"
                  ? {
                      y: [0, -78, -92, -36, 0],
                      scale: [1, 1.18, 1.24, 1.08, 1],
                    }
                  : coinPhase === "revealed"
                    ? { y: [0, -10, 0], scale: [1, 1.06, 1] }
                    : { y: 0, scale: 1 }
              }
              transition={
                coinPhase === "flipping"
                  ? { duration: 1.5, ease: [0.22, 0.72, 0.28, 1] }
                  : { duration: 0.35 }
              }
            >
              <motion.div
                className="coin-3d-body"
                animate={{
                  rotateY:
                    coinPhase === "flipping"
                      ? 1800 + (coinLanded === "ก้อย" ? 180 : 0)
                      : coinPhase === "revealed"
                        ? coinLanded === "ก้อย"
                          ? 180
                          : 0
                        : 0,
                }}
                transition={{
                  duration: coinPhase === "flipping" ? 1.5 : 0.4,
                  ease: [0.2, 0.8, 0.25, 1],
                }}
              >
                <div className="coin-face coin-head">
                  <span>หัว</span>
                  <small>HEAD</small>
                </div>
                <div className="coin-face coin-tail">
                  <span>ก้อย</span>
                  <small>TAIL</small>
                </div>
              </motion.div>
            </motion.div>

            <motion.div
              className="coin-shadow"
              animate={
                coinPhase === "flipping"
                  ? { scale: [1, 0.45, 0.35, 0.7, 1], opacity: [0.35, 0.12, 0.1, 0.24, 0.35] }
                  : { scale: 1, opacity: 0.32 }
              }
              transition={{ duration: 1.5 }}
            />
          </div>

          <h2>โยนเหรียญทายผล</h2>
          <p>
            {coinPhase === "flipping"
              ? `คุณเลือก "${coinChoice}" · เหรียญกำลังหมุนกลางอากาศ...`
              : "ทายฝั่งหัวหรือก้อยให้ถูก รับโบนัสทันที +฿10"}
          </p>

          <div className="coin-actions">
            <button
              className={`game-choice-head ${coinChoice === "หัว" && coinPhase === "flipping" ? "active-pick" : ""}`}
              disabled={coinPhase === "flipping"}
              onClick={() => flipCoin("หัว")}
            >
              เลือกหัว (HEAD)
            </button>
            <button
              className={`game-choice-tail ${coinChoice === "ก้อย" && coinPhase === "flipping" ? "active-pick" : ""}`}
              disabled={coinPhase === "flipping"}
              onClick={() => flipCoin("ก้อย")}
            >
              เลือกก้อย (TAIL)
            </button>
          </div>

          <AnimatePresence>
            {coinPhase === "revealed" && (
              <motion.div
                className={`game-result-banner ${coinWon ? "win" : "lose"}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <Sparkles size={15} />
                <span>
                  ออก <b>{coinLanded}</b> · {coinWon ? "ทายแม่นมาก! รับโบนัส +฿10" : "รอบนี้พลาดไปนิดเดียว ลองใหม่ได้เลย"}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </article>

        <article className="minigame-card chest-card">
          <div className="minigame-card-top">
            <span className="mini-kicker">03 · 9-CHEST RISK RUN</span>
            <span className="mini-tag epic">เงิน {settings.chestCashPercent}% · เกลือ {settings.chestSaltPercent}%</span>
          </div>

          <div className="chest-score-bar">
            <span>เครดิตสะสมรอบนี้ <b>฿{chestPending}</b></span>
            <span>เปิดแล้ว {openedChests.filter(Boolean).length}/9</span>
          </div>
          <p className="chest-rules-copy">เปิดได้ทีละใบ · ได้เงินแล้วเลือกฝากหรือเปิดต่อ · เจอเกลือเครดิตสะสมรอบนี้หายทั้งหมด (ไม่หัก Wallet)</p>

          <div className="chest-grid" role="group" aria-label="เลือกหีบปริศนา 9 ใบ">
            {Array.from({ length: 9 }).map((_, index) => {
              const opened = openedChests[index];
              const active = chestPhase === "opening" && chestIndex === index;
              const outcome = chestRevealed[index];
              return (
                <motion.button
                  key={index}
                  type="button"
                  className={`chest-choice ${opened ? "opened" : ""} ${active ? "opening" : ""} ${outcome ? `outcome-${outcome.kind}` : ""}`}
                  disabled={chestBoard.length !== 9 || opened || chestRoundDone || chestPhase === "opening"}
                  onClick={() => openChest(index)}
                  whileTap={{ scale: 0.92 }}
                  animate={active ? { rotate: [-3, 3, -2, 2, 0], y: [0, -3, 0, -2, 0] } : { rotate: 0, y: 0 }}
                  transition={active ? { duration: 0.42, repeat: 2 } : { duration: 0.2 }}
                  aria-label={outcome ? `หีบ ${index + 1}: ${outcome.kind === "cash" ? `ได้เงิน ${outcome.amount} บาท` : outcome.kind === "salt" ? "เกลือ" : "ลองใหม่"}` : `เปิดหีบใบที่ ${index + 1}`}
                >
                  <span className="chest-choice-number">{index + 1}</span>
                  {outcome ? (
                    <span className="chest-choice-result">{outcome.kind === "cash" ? `฿${outcome.amount}` : outcome.kind === "salt" ? "เกลือ" : "ลองใหม่"}</span>
                  ) : <Gift size={25} />}
                </motion.button>
              );
            })}
          </div>

          <p className="chest-live-message" aria-live="polite">{chestMessage || "เริ่มเกมแล้วเลือกหีบ 1 จาก 9 ใบ"}</p>
          <div className="chest-game-actions">
            {chestBoard.length === 0 || chestRoundDone ? (
              <button className="game-play-button game-play-chest" onClick={startChestRound}>
                <Gift size={16} /> {chestRoundDone ? "เริ่มรอบใหม่" : "เริ่มเกมหีบ 9 ใบ"}
              </button>
            ) : (
              <button className="game-play-button game-play-chest" onClick={bankChestWinnings} disabled={chestPending <= 0 || chestRoundDone || chestPhase === "opening"}>
                <BadgeCheck size={16} /> ฝากเครดิตที่สะสม ฿{chestPending}
              </button>
            )}
          </div>
        </article>

        <article className="minigame-card rps-card">
          <div className="minigame-card-top">
            <span className="mini-kicker">04 · ARCADE DUEL</span>
            <span className="rps-scoreboard">
              คุณ <b>{rpsScore.player}</b> : <b>{rpsScore.bot}</b> บอท
            </span>
          </div>

          <div
            className={`rps-stage ${rpsPhase === "countdown" ? "rps-stage-countdown" : ""} ${rpsPhase === "revealed" ? `rps-stage-${rpsVerdict}` : ""}`}
            aria-live="polite"
          >
            <div className="rps-player">
              <span className="rps-player-label">คุณ</span>
              <motion.span
                className="rps-hand"
                animate={
                  rpsPhase === "countdown"
                    ? { y: [0, -14, 0], rotate: [-8, 6, -8] }
                    : rpsPhase === "revealed" && rpsVerdict === "win"
                      ? { scale: [1, 1.18, 1.05] }
                      : { y: 0, rotate: 0, scale: 1 }
                }
                transition={
                  rpsPhase === "countdown"
                    ? { repeat: Infinity, duration: 0.48 }
                    : { duration: 0.3 }
                }
              >
                {rpsPhase === "revealed"
                  ? rpsChoices.find((c) => c.id === rpsPlayerChoice)?.icon
                  : "✊"}
              </motion.span>
            </div>

            <div className="rps-versus-col">
              <motion.span
                className="rps-versus"
                animate={rpsPhase === "countdown" ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                transition={{ repeat: rpsPhase === "countdown" ? Infinity : 0, duration: 0.48 }}
              >
                {rpsPhase === "countdown" ? (
                  beatLabels[rpsBeat]
                ) : rpsPhase === "revealed" ? (
                  <Zap size={16} />
                ) : (
                  <Swords size={15} />
                )}
              </motion.span>
            </div>

            <div className="rps-player">
              <span className="rps-player-label">BlueBot</span>
              <motion.span
                className="rps-hand"
                animate={
                  rpsPhase === "countdown"
                    ? { y: [0, -14, 0], rotate: [8, -6, 8] }
                    : rpsPhase === "revealed" && rpsVerdict === "lose"
                      ? { scale: [1, 1.18, 1.05] }
                      : { y: 0, rotate: 0, scale: 1 }
                }
                transition={
                  rpsPhase === "countdown"
                    ? { repeat: Infinity, duration: 0.48 }
                    : { duration: 0.3 }
                }
              >
                {rpsPhase === "revealed"
                  ? rpsChoices.find((c) => c.id === rpsComputerChoice)?.icon
                  : "🤖"}
              </motion.span>
            </div>
          </div>

          <h2>เป่ายิ้งฉุบดวลบอท</h2>
          <p>
            {rpsPhase === "countdown"
              ? "เตรียมตัว... เป่า ยิ้ง ฉุบ! ออกพร้อมกัน"
              : "เลือกค้อน กระดาษ หรือกรรไกร ชนะบอทรับ +฿10"}
          </p>

          <div className="rps-choice-row">
            {rpsChoices.map((item) => (
              <button
                key={item.id}
                className={`rps-choice-button rps-choice-${item.id} ${rpsPlayerChoice === item.id && rpsPhase === "countdown" ? "picked" : ""}`}
                disabled={rpsPhase === "countdown"}
                onClick={() => playRps(item.id)}
              >
                <span>{item.icon}</span>
                <small>{item.label}</small>
              </button>
            ))}
          </div>

          <AnimatePresence>
            {rpsMessage && (
              <motion.div
                className={`rps-result rps-result-${rpsVerdict}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <Sparkles size={15} />
                <span>{rpsMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </article>
      </div>

      <div className="guarantee-row">
        <div className="guarantee-icon">
          <Trophy size={20} />
        </div>
        <div className="guarantee-copy">
          <b>ภารกิจเล่นครบ 5 รอบ รับโบนัสฟรี +฿25</b>
          <p>
            {roundCount < 5
              ? `เล่นไปแล้ว ${roundCount} จาก 5 รอบ · อีก ${5 - roundCount} รอบรับรางวัลเลย`
              : milestoneClaimed
                ? "รับโบนัส ฿25 เรียบร้อยแล้ว! กดรีเซ็ตเพื่อเล่นรอบใหม่ได้"
                : "ครบ 5 รอบแล้ว! กดรับโบนัส +฿25 เข้า Wallet ได้เลย"}
          </p>
        </div>
        <div className="guarantee-progress">
          <motion.span
            animate={{ width: `${(roundCount / 5) * 100}%` }}
            transition={{ duration: 0.4 }}
          />
        </div>
        {roundCount >= 5 && !milestoneClaimed ? (
          <button type="button" className="claim-bonus-btn" onClick={claimMilestone}>
            <BadgeCheck size={15} /> รับโบนัส +฿25
          </button>
        ) : milestoneClaimed ? (
          <button type="button" className="outline-button compact" onClick={resetMilestone}>
            <RotateCcw size={13} /> เล่นรอบใหม่
          </button>
        ) : (
          <span className="milestone-counter">{roundCount}/5</span>
        )}
      </div>

      <div className="game-warning" style={{ marginTop: 16 }}>
        <ShieldCheck size={17} />
        <span>มินิเกมเล่นฟรี 100% ไม่หักเงินในกระเป๋า โบนัสที่ได้ใช้ทดสอบสั่งซื้อสินค้าภายในร้านได้ทันที</span>
      </div>
    </section>
  );
}
