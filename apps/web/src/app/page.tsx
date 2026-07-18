"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { connectAndSign, stakeTransaction } from "@/lib/nimiq-wallet";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const PLATFORM_WALLET = "NQ27 9CG2 XP33 N5NH 29EP 2YUS LMKV 3EM0 R4DJ";

interface StakeEntry {
  id: string;
  amount: number;
  txHash: string;
  createdAt: string;
  earned: number;
  unlocked: boolean;
  unlockDate: string;
}

interface LeaderboardEntry {
  wallet: string;
  points: number;
  totalStaked: number;
}

// ─── Confetti (keeps the success moment satisfying) ───────────────────
function fireConfetti() {
  const canvas = document.getElementById("confetti-canvas") as HTMLCanvasElement;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ["#6366f1", "#818cf8", "#10b981", "#34d399", "#f59e0b"];
  const particles: { x: number; y: number; vx: number; vy: number; size: number; color: string; rot: number; rotV: number; life: number }[] = [];

  for (let i = 0; i < 60; i++) {
    particles.push({
      x: canvas.width / 2 + (Math.random() - 0.5) * 160,
      y: canvas.height / 2,
      vx: (Math.random() - 0.5) * 14,
      vy: Math.random() * -12 - 3,
      size: Math.random() * 6 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360,
      rotV: (Math.random() - 0.5) * 10,
      life: 1,
    });
  }

  const tick = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      if (p.life <= 0) continue;
      alive = true;
      p.x += p.vx;
      p.vy += 0.2;
      p.y += p.vy;
      p.rot += p.rotV;
      p.life -= 0.015;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (alive) requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
  requestAnimationFrame(tick);
}

// ─── Animated Number ──────────────────────────────────────────────────
function Num({ value, decimals = 4 }: { value: number; decimals?: number }) {
  const [d, setD] = useState(value);
  const ref = useRef(value);
  useEffect(() => {
    const s = ref.current, e = value;
    if (s === e) return;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - t0) / 600, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setD(s + (e - s) * ease);
      if (p < 1) requestAnimationFrame(tick);
      else ref.current = e;
    };
    requestAnimationFrame(tick);
  }, [value]);
  return <span>{d.toFixed(decimals)}</span>;
}

// ─── Toast ────────────────────────────────────────────────────────────
function Toast({ msg, type, onClose }: { msg: string; type: "ok" | "err"; onClose: () => void }) {
  useEffect(() => { const t = setTimeout(onClose, 4000); return () => clearTimeout(t); }, [onClose]);
  return (
    <div className="fixed bottom-6 right-6 z-50 animate-slide-up" style={{
      background: type === "ok" ? "#052e16" : "#450a0a",
      border: `1px solid ${type === "ok" ? "#166534" : "#7f1d1d"}`,
      borderRadius: "var(--radius-lg)", padding: "14px 20px",
    }}>
      <div className="flex items-center gap-3">
        <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: type === "ok" ? "#166534" : "#7f1d1d" }}>
          {type === "ok"
            ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5"><path d="M20 6L9 17l-5-5" /></svg>
            : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f87171" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12" /></svg>}
        </div>
        <span className="text-sm font-medium" style={{ color: "#e4e4e7" }}>{msg}</span>
      </div>
    </div>
  );
}

// ─── Progress Ring ────────────────────────────────────────────────────
function Ring({ pct, size = 52, sw = 3 }: { pct: number; size?: number; sw?: number }) {
  const r = (size - sw) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#27272a" strokeWidth={sw} />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#6366f1" strokeWidth={sw}
        strokeDasharray={c} strokeDashoffset={c - (Math.min(pct,100)/100)*c}
        strokeLinecap="round" style={{ transition: "stroke-dashoffset 0.8s ease" }} />
    </svg>
  );
}

// ─── Rank ─────────────────────────────────────────────────────────────
  const RANKS = [
    { name: "Bronze", min: 0, color: "#cd7f32" },
    { name: "Silver", min: 2000, color: "#94a3b8" },
    { name: "Gold", min: 10000, color: "#eab308" },
    { name: "Diamond", min: 50000, color: "#06b6d4" },
  ];

function getRank(pts: number) {
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (pts >= RANKS[i].min) return { ...RANKS[i], idx: i };
  }
  return { ...RANKS[0], idx: 0 };
}

function rankPct(pts: number) {
  const r = getRank(pts);
  const next = RANKS[r.idx + 1];
  if (!next) return 100;
  return ((pts - r.min) / (next.min - r.min)) * 100;
}

// ─── Modal ────────────────────────────────────────────────────────────
function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center animate-fade-in" style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}>
      <div className="w-full max-w-sm rounded-2xl p-6 relative animate-scale-in" style={{ background: "#18181b", border: "1px solid #27272a" }}>
        <button onClick={onClose} className="absolute top-3 right-3 p-1.5 rounded-lg" style={{ color: "#71717a" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
        {children}
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────
export default function HomePage() {
  const [wallet, setWallet] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [user, setUser] = useState<any>(null);
  const [stakes, setStakes] = useState<StakeEntry[]>([]);
  const [totalStaked, setTotalStaked] = useState(0);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "ok" | "err" } | null>(null);
  const [tab, setTab] = useState<"stake" | "positions" | "leaderboard" | "referrals">("stake");
  const [showModal, setShowModal] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState<{ show: boolean; amount: number }>({ show: false, amount: 0 });

  const token = user?.token;
  const pts = user?.user?.points ?? user?.points ?? 0;
  const refCode = user?.user?.referralCode ?? user?.referralCode ?? "";
  const refCount = user?.user?.totalReferrals ?? user?.totalReferrals ?? 0;
  const earned = stakes.reduce((s, x) => s + x.earned, 0);
  const num = Number(amount) || 0;
  const daily = num * 0.025 / 365;
  const rank = getRank(pts);

  const fmt = (a: string) => `${a.slice(0, 10)}...${a.slice(-5)}`;

  // ─── Data fetching ─────────────────────────────────────────────
  const fetchStakes = useCallback(async () => {
    if (!wallet || !token) return;
    try {
      const r = await fetch(`${API_URL}/stake/stakes?wallet=${encodeURIComponent(wallet)}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!r.ok) return;
      const d = await r.json();
      setStakes(d.stakes || []);
      setTotalStaked(d.totalStaked || 0);
    } catch {}
  }, [wallet, token]);

  const fetchLB = useCallback(async () => {
    try {
      const r = await fetch(`${API_URL}/user/leaderboard`);
      if (!r.ok) return;
      const d = await r.json();
      setLeaderboard(Array.isArray(d) ? d : []);
    } catch {}
  }, []);

  useEffect(() => { if (wallet && token) fetchStakes(); }, [wallet, token, fetchStakes]);
  useEffect(() => { fetchLB(); const i = setInterval(fetchLB, 30000); return () => clearInterval(i); }, [fetchLB]);
  useEffect(() => { if (!stakes.length) return; const i = setInterval(fetchStakes, 5000); return () => clearInterval(i); }, [stakes.length, fetchStakes]);

  // ─── Actions ───────────────────────────────────────────────────
  const needWallet = (action: string) => {
    if (wallet) return true;
    setPending(action);
    setShowModal(true);
    return false;
  };

  const connect = async () => {
    setLoading(true);
    try {
      const nR = await fetch(`${API_URL}/auth/nonce`, { method: "POST", headers: { "Content-Type": "application/json" } });
      if (!nR.ok) throw new Error("API not running");
      const { nonce } = await nR.json();
      const msg = `Sign this message to authenticate with NimiqStake.\n\nNonce: ${nonce}`;
      const res = await connectAndSign(msg);
      if (!res) { setShowModal(false); setPending(null); return; }
      const lR = await fetch(`${API_URL}/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: res.wallet, message: msg, signature: res.signature }),
      });
      if (!lR.ok) throw new Error("Login failed");
      const data = await lR.json();
      if (data.token) localStorage.setItem("token", data.token);
      setUser(data);
      setWallet(res.wallet);
      setShowModal(false);
      setPending(null);
    } catch (e: any) {
      setToast({ msg: e.message, type: "err" });
      setPending(null);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null); setWallet(null); setStakes([]); setTotalStaked(0); setTab("stake");
  };

  const handleStake = async () => {
    if (!needWallet("stake") || !token || num < 100000) return;
    setLoading(true);
    try {
      const proof = await stakeTransaction(PLATFORM_WALLET, num);
      const r = await fetch(`${API_URL}/stake/stake`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ wallet, amount: num, txHash: proof.hash, sender: proof.sender, recipient: proof.recipient, txValue: proof.value }),
      });
      if (!r.ok) { const e = await r.json(); throw new Error(e.message); }
      setAmount("");
      await fetchStakes();
      await fetchLB();
      setCelebrate({ show: true, amount: num });
      fireConfetti();
    } catch (e: any) {
      setToast({ msg: e.message || "Stake failed", type: "err" });
    } finally {
      setLoading(false);
    }
  };

  const handleUnstake = async (id: string) => {
    if (!needWallet("unstake") || !token) return;
    setLoading(true);
    try {
      const r = await fetch(`${API_URL}/stake/unstake`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ wallet, stakeId: id }),
      });
      if (!r.ok) { const e = await r.json(); throw new Error(e.message); }
      await fetchStakes();
      setToast({ msg: "Unstaked successfully", type: "ok" });
    } catch (e: any) {
      setToast({ msg: e.message, type: "err" });
    } finally {
      setLoading(false);
    }
  };

  const copyRef = () => {
    if (!needWallet("copy")) return;
    if (refCode) {
      const url = `${window.location.origin}?ref=${refCode}`;
      navigator.clipboard.writeText(url);
      setToast({ msg: "Referral link copied", type: "ok" });
    }
  };

  const ttl = (d: string) => {
    const diff = new Date(d).getTime() - Date.now();
    if (diff <= 0) return null;
    return { d: Math.floor(diff / 864e5), h: Math.floor((diff % 864e5) / 36e5), m: Math.floor((diff % 36e5) / 6e4) };
  };

  // ─── Nav ───────────────────────────────────────────────────────
  const tabs = [
    { id: "stake" as const, label: "Stake" },
    { id: "positions" as const, label: "Positions" },
    { id: "leaderboard" as const, label: "Leaderboard" },
    { id: "referrals" as const, label: "Referrals" },
  ];

  // ═══════════════════════ RENDER ════════════════════════════════
  return (
    <div className="min-h-screen flex">
      <canvas id="confetti-canvas" />
      {toast && <Toast msg={toast.msg} type={toast.type} onClose={() => setToast(null)} />}

      {/* Celebrate overlay */}
      {celebrate.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ background: "rgba(0,0,0,0.6)" }}
          onClick={() => setCelebrate({ show: false, amount: 0 })}>
          <div className="text-center animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="w-16 h-16 mx-auto mb-5 rounded-full flex items-center justify-center" style={{ background: "#052e16", border: "2px solid #166534" }}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5"><path d="M20 6L9 17l-5-5" /></svg>
            </div>
            <h2 className="text-2xl font-bold mb-1">Staked</h2>
            <p className="text-lg" style={{ color: "#a1a1aa" }}><span className="text-white font-semibold">{celebrate.amount.toLocaleString()}</span> NIM locked</p>
            <p className="text-sm mt-2" style={{ color: "#52525b" }}>Earning 2.5% APY</p>
          </div>
        </div>
      )}

      {/* Connect modal */}
      {showModal && (
        <Modal onClose={() => { setShowModal(false); setPending(null); }}>
          <div className="text-center mb-5">
            <h2 className="text-lg font-semibold mb-1">Connect Wallet</h2>
            <p className="text-sm" style={{ color: "#71717a" }}>Sign a message to authenticate</p>
          </div>
          <button onClick={connect} disabled={loading}
            className="w-full h-11 rounded-xl text-sm font-medium text-white transition-all"
            style={{ background: loading ? "#27272a" : "#6366f1", cursor: loading ? "wait" : "pointer" }}>
            {loading ? <span className="flex items-center justify-center gap-2"><svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4" /></svg>Connecting...</span> : "Open Nimiq Hub"}
          </button>
        </Modal>
      )}

      {/* ── Sidebar (desktop) ── */}
      <aside className="hidden md:flex w-60 flex-shrink-0 flex-col" style={{ background: "#0f0f12", borderRight: "1px solid #27272a" }}>
        <div className="px-5 py-4" style={{ borderBottom: "1px solid #27272a" }}>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "#18181b", border: "1px solid #27272a" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M7 20V4h2l6 12V4h2v16h-2l-6-12v12H7z" fill="white"/>
              </svg>
            </div>
            <span className="text-base font-semibold tracking-tight">NimiqStake</span>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className="w-full text-left px-3.5 py-3 rounded-lg text-sm font-medium transition-all duration-150"
              style={{
                background: tab === t.id ? "#27272a" : "transparent",
                color: tab === t.id ? "#fafafa" : "#71717a",
              }}
              onMouseEnter={e => { if (tab !== t.id) { e.currentTarget.style.background = "#1a1a1e"; e.currentTarget.style.color = "#a1a1aa"; } }}
              onMouseLeave={e => { if (tab !== t.id) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "#71717a"; } }}>
              {t.label}
            </button>
          ))}
        </nav>

        <div className="p-3" style={{ borderTop: "1px solid #27272a" }}>
          {wallet ? (
            <div className="space-y-2">
              <div className="px-3 py-2.5 rounded-lg" style={{ background: "#18181b" }}>
                <div className="text-[10px] uppercase tracking-wider font-medium mb-1" style={{ color: "#52525b" }}>Wallet</div>
                <div className="text-xs font-mono" style={{ color: "#a1a1aa" }}>{fmt(wallet)}</div>
              </div>
              <div className="px-3 py-2 rounded-lg" style={{ background: "#18181b" }}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] uppercase tracking-wider font-medium" style={{ color: "#52525b" }}>Rank</span>
                  <span className="text-xs font-semibold" style={{ color: rank.color }}>{rank.name}</span>
                </div>
                <div className="h-1 rounded-full" style={{ background: "#27272a" }}>
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${rankPct(pts)}%`, background: rank.color }} />
                </div>
                <div className="text-[10px] mt-1" style={{ color: "#52525b" }}>
                  {RANKS[rank.idx + 1] ? `${RANKS[rank.idx + 1].min - pts} pts to ${RANKS[rank.idx + 1].name}` : "Max"}
                </div>
              </div>
              <button onClick={logout}
                className="w-full px-3 py-2 rounded-lg text-xs font-medium transition-colors"
                style={{ color: "#f87171", background: "rgba(248,113,113,0.06)" }}>
                Disconnect
              </button>
            </div>
          ) : (
            <button onClick={() => { setPending(null); setShowModal(true); }}
              className="w-full h-10 rounded-lg text-sm font-medium text-white transition-all"
              style={{ background: "#6366f1" }}>
              Connect Wallet
            </button>
          )}
        </div>
      </aside>

      {/* ── Mobile bottom nav ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around py-2 px-1" style={{ background: "#0f0f12", borderTop: "1px solid #27272a" }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className="flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-[10px] font-medium transition-colors"
            style={{ color: tab === t.id ? "#fafafa" : "#52525b" }}>
            {t.id === "stake" && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" /></svg>}
            {t.id === "positions" && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></svg>}
            {t.id === "leaderboard" && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 21V11M12 21V3M16 21V8M4 21h16" /></svg>}
            {t.id === "referrals" && <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4-4h4a4 4 0 014 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" /></svg>}
            <span>{t.label}</span>
          </button>
        ))}
        {wallet ? (
          <button onClick={() => {}} className="flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-[10px] font-medium" style={{ color: "#818cf8" }}>
            <div className="w-5 h-5 rounded-full flex items-center justify-center" style={{ background: "#6366f1" }}>
              <span className="text-[8px] font-bold text-white">N</span>
            </div>
            <span>{fmt(wallet)}</span>
          </button>
        ) : (
          <button onClick={() => { setPending(null); setShowModal(true); }} className="flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-[10px] font-medium" style={{ color: "#6366f1" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 12V8H6a2 2 0 01-2-2c0-1.1.9-2 2-2h12v4" /><path d="M4 6v12a2 2 0 002 2h14v-4" /><circle cx="18" cy="16" r="2" /><circle cx="8" cy="16" r="2" /></svg>
            <span>Connect</span>
          </button>
        )}
      </nav>

      {/* ── Main ── */}
      <main className="flex-1 flex flex-col min-h-screen md:pb-0 pb-16">
        {/* Header */}
        <header className="flex items-center justify-between px-4 md:px-8 py-3" style={{ borderBottom: "1px solid #27272a", background: "rgba(9,9,11,0.8)", backdropFilter: "blur(8px)" }}>
          <div>
            <h1 className="text-lg font-semibold">{tab.charAt(0).toUpperCase() + tab.slice(1)}</h1>
            <p className="text-xs" style={{ color: "#71717a" }}>
              {tab === "stake" && "Earn 2.5% APY on staked NIM"}
              {tab === "positions" && `${stakes.length} active`}
              {tab === "leaderboard" && "Ranked by points"}
              {tab === "referrals" && "Share and earn"}
            </p>
          </div>
          {wallet && (
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-md" style={{ background: `${rank.color}15`, color: rank.color, border: `1px solid ${rank.color}30` }}>
                {rank.name}
              </span>
              <span className="text-xs font-mono" style={{ color: "#a1a1aa" }}>{pts} pts</span>
            </div>
          )}
        </header>

        <div className="flex-1 p-4 md:p-8 overflow-y-auto flex flex-col">
          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3 mb-6 md:mb-8">
            {[
              { label: "Total Staked", val: totalStaked.toLocaleString(), unit: "NIM" },
              { label: "Earned", val: earned.toFixed(4), unit: "NIM", green: true },
              { label: "Positions", val: stakes.length.toString(), unit: "active" },
              { label: "Points", val: pts.toString(), unit: "pts", purple: true },
            ].map((s, i) => (
              <div key={i} className="rounded-xl p-4" style={{ background: "#18181b", border: "1px solid #27272a", animation: `fadeInUp 0.3s ease ${i * 0.05}s both` }}>
                <div className="text-[10px] uppercase tracking-wider font-medium mb-2" style={{ color: "#52525b" }}>{s.label}</div>
                <div className="text-xl font-semibold font-mono" style={{ color: s.green ? "#10b981" : s.purple ? "#818cf8" : "#fafafa" }}>{s.val}</div>
                <div className="text-[10px] mt-0.5" style={{ color: "#52525b" }}>{s.unit}</div>
              </div>
            ))}
          </div>

          {/* ── Stake ── */}
          {tab === "stake" && (
            <div className="max-w-2xl mx-auto mt-4 md:mt-8 flex-1 flex flex-col justify-center" style={{ animation: "fadeInUp 0.3s ease 0.15s both" }}>
              <div className="rounded-2xl p-6 md:p-10" style={{ background: "#18181b", border: "1px solid #27272a" }}>
                <div className="mb-5">
                  <label className="text-xs font-medium uppercase tracking-wider" style={{ color: "#52525b" }}>Amount</label>
                </div>

                <div className="relative mb-3">
                  <input type="text" inputMode="decimal" placeholder="0" value={amount}
                    onChange={e => { const v = e.target.value; if (v === "" || /^\d*\.?\d*$/.test(v)) setAmount(v); }}
                    className="w-full outline-none font-mono"
                    style={{
                      background: "#09090b", border: "1px solid #27272a", borderRadius: "var(--radius-md)",
                      padding: "20px 60px 20px 16px", color: "#fafafa", fontSize: "clamp(1.5rem, 5vw, 2.5rem)", fontWeight: 600,
                      transition: "border-color 0.15s",
                    }}
                    onFocus={e => e.target.style.borderColor = "#6366f1"}
                    onBlur={e => e.target.style.borderColor = "#27272a"}
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium" style={{ color: "#52525b" }}>NIM</span>
                </div>

                <div className="flex gap-1.5 md:gap-2 mb-4 md:mb-5">
                  {[100000, 1000000, 5000000, 10000000].map(q => (
                    <button key={q} onClick={() => setAmount(q.toString())}
                      className="flex-1 py-2 md:py-2.5 rounded-lg text-xs md:text-sm font-medium transition-colors"
                      style={{
                        background: num === q ? "#27272a" : "transparent",
                        color: num === q ? "#fafafa" : "#52525b",
                        border: `1px solid ${num === q ? "#3f3f46" : "#27272a"}`,
                      }}>
                      {q >= 1000000 ? `${q / 1000000}M` : `${q / 1000}k`}
                    </button>
                  ))}
                </div>

                {num > 0 && num < 100000 && (
                  <div className="flex items-center justify-between px-4 py-3 rounded-lg mb-5 animate-fade-in" style={{ background: "#2d1215", border: "1px solid #7f1d1d" }}>
                    <span className="text-xs" style={{ color: "#fca5a5" }}>Minimum stake is 100,000 NIM</span>
                  </div>
                )}

                {num > 0 && num >= 100000 && (
                  <div className="flex items-center justify-between px-4 py-3 rounded-lg mb-5 animate-fade-in" style={{ background: "#052e16", border: "1px solid #166534" }}>
                    <span className="text-xs" style={{ color: "#86efac" }}>Daily earnings</span>
                    <span className="text-xs font-semibold font-mono" style={{ color: "#22c55e" }}>+{daily.toFixed(4)} NIM</span>
                  </div>
                )}

                <button onClick={handleStake} disabled={loading || num < 100000}
                  className="w-full h-14 rounded-xl text-base font-medium text-white transition-all duration-150"
                  style={{
                    background: loading || num < 100000 ? "#27272a" : "#6366f1",
                    cursor: loading || num < 100000 ? "not-allowed" : "pointer",
                  }}
                  onMouseEnter={e => { if (!loading && num >= 100000) e.currentTarget.style.background = "#5558e6"; }}
                  onMouseLeave={e => { if (!loading && num >= 100000) e.currentTarget.style.background = "#6366f1"; }}>
                  {loading ? <span className="flex items-center justify-center gap-2"><svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4" /></svg>Processing...</span>
                    : `Stake${num > 0 ? ` ${num} NIM` : ""}`}
                </button>


              </div>
            </div>
          )}

          {/* ── Positions ── */}
          {tab === "positions" && (
            <div style={{ animation: "fadeInUp 0.3s ease 0.15s both" }}>
              {stakes.length === 0 ? (
                <div className="text-center py-16 rounded-xl" style={{ background: "#18181b", border: "1px solid #27272a" }}>
                  <p className="text-sm mb-4" style={{ color: "#71717a" }}>No positions yet</p>
                  <button onClick={() => setTab("stake")} className="px-5 py-2 rounded-lg text-sm font-medium text-white" style={{ background: "#6366f1" }}>Start Staking</button>
                </div>
              ) : (
                <div className="space-y-2">
                  {stakes.map((s, i) => {
                    const tl = ttl(s.unlockDate);
                    const pct = tl ? ((14*864e5 - (new Date(s.unlockDate).getTime()-Date.now()))/(14*864e5))*100 : 100;
                    return (
                      <div key={s.id} className="flex items-center justify-between rounded-xl px-4 md:px-5 py-3 md:py-4"
                        style={{ background: "#18181b", border: "1px solid #27272a", animation: `fadeInUp 0.3s ease ${i*0.04}s both` }}>
                        <div className="flex items-center gap-3 md:gap-4">
                          <div className="relative">
                            <Ring pct={pct} size={44} sw={3} />
                            <div className="absolute inset-0 flex items-center justify-center">
                              {tl ? <span className="text-[10px] font-mono font-medium" style={{ color: "#a1a1aa" }}>{tl.d}d</span>
                                : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5"><path d="M20 6L9 17l-5-5" /></svg>}
                            </div>
                          </div>
                          <div>
                            <div className="text-base font-semibold font-mono">{s.amount.toLocaleString()} <span className="text-xs font-normal" style={{ color: "#71717a" }}>NIM</span></div>
                            <div className="text-[11px]" style={{ color: "#52525b" }}>{new Date(s.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 md:gap-6">
                          <div className="text-right">
                            <div className="text-sm font-semibold font-mono" style={{ color: "#10b981" }}>+<Num value={s.earned} /></div>
                            <div className="text-[10px]" style={{ color: "#52525b" }}>earned</div>
                          </div>
                          <div className="text-right min-w-[90px]">
                            {tl ? <>
                              <div className="text-xs font-medium" style={{ color: "#a1a1aa" }}>{tl.d}d {tl.h}h</div>
                              <div className="text-[10px]" style={{ color: "#52525b" }}>until unlock</div>
                            </> : <span className="text-[11px] font-medium px-2 py-0.5 rounded" style={{ color: "#22c55e", background: "#052e16" }}>Ready</span>}
                          </div>
                          <button onClick={() => handleUnstake(s.id)} disabled={loading || !s.unlocked}
                            className="px-4 py-2 rounded-lg text-xs font-medium transition-all"
                            style={{
                              background: s.unlocked ? "#dc2626" : "#27272a",
                              color: s.unlocked ? "white" : "#52525b",
                              cursor: s.unlocked && !loading ? "pointer" : "not-allowed",
                              opacity: s.unlocked ? 1 : 0.5,
                            }}>
                            {s.unlocked ? "Unstake" : "Locked"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── Leaderboard ── */}
          {tab === "leaderboard" && (
            <div style={{ animation: "fadeInUp 0.3s ease 0.15s both" }}>
              {leaderboard.length === 0 ? (
                <div className="text-center py-16 rounded-xl" style={{ background: "#18181b", border: "1px solid #27272a" }}>
                  <p className="text-sm" style={{ color: "#71717a" }}>No data yet</p>
                </div>
              ) : (
                <div className="overflow-x-auto -mx-4 md:mx-0 px-4 md:px-0">
                  <div className="rounded-xl" style={{ border: "1px solid #27272a", minWidth: "420px" }}>
                    <div className="grid grid-cols-[36px_1fr_80px_80px] md:grid-cols-[48px_1fr_100px_100px] px-3 md:px-5 py-2.5 text-[10px] uppercase tracking-wider font-medium" style={{ background: "#18181b", color: "#52525b", borderBottom: "1px solid #27272a" }}>
                      <span>#</span><span>User</span><span className="text-right">Points</span><span className="text-right">Staked</span>
                    </div>
                    {leaderboard.map((e, i) => {
                      const me = wallet && e.wallet === wallet;
                      return (
                        <div key={i}
                          className="grid grid-cols-[36px_1fr_80px_80px] md:grid-cols-[48px_1fr_100px_100px] items-center px-3 md:px-5 py-2.5 md:py-3 text-sm transition-colors"
                          style={{ background: me ? "rgba(99,102,241,0.05)" : i % 2 ? "#18181b" : "#0f0f12", borderBottom: "1px solid #27272a" }}>
                          <span className="font-mono text-xs" style={{ color: i < 3 ? "#eab308" : "#52525b" }}>{i === 0 ? "1" : i + 1}</span>
                          <span className="font-mono text-xs truncate" style={{ color: me ? "#818cf8" : "#a1a1aa" }}>
                            {fmt(e.wallet)} {me && <span style={{ color: "#52525b" }}>(you)</span>}
                          </span>
                          <span className="text-right font-mono text-xs font-medium" style={{ color: "#818cf8" }}>{e.points}</span>
                          <span className="text-right font-mono text-xs" style={{ color: "#71717a" }}>{(e.totalStaked||0).toLocaleString()}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Referrals ── */}
          {tab === "referrals" && (
            <div className="max-w-3xl mx-auto mt-4 md:mt-8 flex-1 flex flex-col justify-center" style={{ animation: "fadeInUp 0.3s ease 0.15s both" }}>
              <div className="rounded-2xl p-6 md:p-14 mb-4 md:mb-6" style={{ background: "#18181b", border: "1px solid #27272a" }}>
                <label className="text-xs md:text-sm font-medium uppercase tracking-wider block mb-3 md:mb-4" style={{ color: "#52525b" }}>Your Referral Link</label>
                <div className="flex items-center gap-2 md:gap-4">
                  <span className="flex-1 text-sm md:text-lg font-mono truncate" style={{ color: "#818cf8" }}>{typeof window !== "undefined" ? `${window.location.origin}?ref=${refCode}` : refCode || "—"}</span>
                  <button onClick={copyRef} className="px-3 md:px-5 py-2 md:py-2.5 rounded-lg text-xs md:text-sm font-medium transition-all duration-150 shrink-0"
                    style={{ background: "#6366f1", color: "white" }}
                    onMouseEnter={e => e.currentTarget.style.background = "#5558e6"}
                    onMouseLeave={e => e.currentTarget.style.background = "#6366f1"}>Copy Link</button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 md:gap-5">
                <div className="rounded-2xl p-5 md:p-10" style={{ background: "#18181b", border: "1px solid #27272a" }}>
                  <div className="text-[10px] md:text-xs uppercase tracking-wider font-medium mb-2 md:mb-3" style={{ color: "#52525b" }}>Referrals</div>
                  <div className="text-2xl md:text-4xl font-semibold font-mono">{refCount}</div>
                </div>
                <div className="rounded-2xl p-5 md:p-10" style={{ background: "#18181b", border: "1px solid #27272a" }}>
                  <div className="text-[10px] md:text-xs uppercase tracking-wider font-medium mb-2 md:mb-3" style={{ color: "#52525b" }}>Points earned</div>
                  <div className="text-2xl md:text-4xl font-semibold font-mono" style={{ color: "#10b981" }}>{user?.user?.referralPoints ?? user?.referralPoints ?? 0}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
