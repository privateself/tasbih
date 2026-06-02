import { useState, useEffect, useRef, useCallback } from "react";

// ─── Constants ────────────────────────────────────────────────────────────────
const DHIKR_LIST = [
  { id: "subhan", arabic: "سُبْحَانَ ٱللَّٰهِ", transliteration: "SubhanAllah", translation: "Glorified is Allah", target: 33, color: "#00D084" },
  { id: "alhamd", arabic: "ٱلْحَمْدُ لِلَّٰهِ", transliteration: "Alhamdulillah", translation: "Praise be to Allah", target: 33, color: "#D4AF37" },
  { id: "allahu", arabic: "ٱللَّٰهُ أَكْبَرُ", transliteration: "Allahu Akbar", translation: "Allah is the Greatest", target: 34, color: "#7C6FE0" },
  { id: "astaghfir", arabic: "أَسْتَغْفِرُ ٱللَّٰهَ", transliteration: "Astaghfirullah", translation: "I seek forgiveness from Allah", target: 100, color: "#3B8FE0" },
  { id: "lailaha", arabic: "لَا إِلَٰهَ إِلَّا ٱللَّٰهُ", transliteration: "La ilaha illallah", translation: "There is no god but Allah", target: 100, color: "#E07C3B" },
];

const THEMES = {
  emerald: { name: "Emerald Gold", bead: "#1a7a4a", beadLight: "#00D084", highlight: "#D4AF37", bg: "#060B12" },
  black: { name: "Black Gold", bead: "#1a1a1a", beadLight: "#444", highlight: "#D4AF37", bg: "#06060a" },
  pearl: { name: "White Pearl", bead: "#c8cdd4", beadLight: "#F8F9FA", highlight: "#7C6FE0", bg: "#0a0a14" },
  ottoman: { name: "Ottoman Green", bead: "#1a4a2a", beadLight: "#2d7a45", highlight: "#c9a84c", bg: "#060e09" },
  sapphire: { name: "Midnight Sapphire", bead: "#1a2a5a", beadLight: "#3B6FE0", highlight: "#a0c4ff", bg: "#06091a" },
};

const SOUND_TYPES = ["Wooden", "Stone", "Crystal", "Silent"];
const QUICK_TARGETS = [33, 99, 100, 1000];

// ─── Sound synthesis ──────────────────────────────────────────────────────────
function playBeadSound(type, volume = 0.5) {
  if (type === "Silent") return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const configs = {
      Wooden: { freq: 320, type: "triangle", attack: 0.001, decay: 0.06 },
      Stone: { freq: 180, type: "sine", attack: 0.001, decay: 0.09 },
      Crystal: { freq: 880, type: "sine", attack: 0.001, decay: 0.12 },
    };
    const c = configs[type] || configs.Wooden;
    osc.frequency.value = c.freq;
    osc.type = c.type;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume * 0.4, ctx.currentTime + c.attack);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + c.decay);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + c.decay + 0.05);
  } catch {}
}

function playCompletionSound(volume = 0.5) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [[0, 440], [0.15, 554], [0.3, 659], [0.45, 880]].forEach(([t, freq]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = "sine";
      gain.gain.setValueAtTime(0, ctx.currentTime + t);
      gain.gain.linearRampToValueAtTime(volume * 0.3, ctx.currentTime + t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.35);
    });
  } catch {}
}

// ─── Storage helpers ──────────────────────────────────────────────────────────
function loadState() {
  try {
    const s = localStorage.getItem("tasbih_v2");
    return s ? JSON.parse(s) : null;
  } catch { return null; }
}
function saveState(s) {
  try { localStorage.setItem("tasbih_v2", JSON.stringify(s)); } catch {}
}

// ─── Tasbih Bead SVG Ring ─────────────────────────────────────────────────────
function BeadRing({ count, target, currentBead, theme }) {
  const beads = Math.min(target, 33);
  const radius = 110;
  const cx = 160, cy = 155;
  const t = THEMES[theme];

  return (
    <svg viewBox="0 0 320 310" style={{ width: "100%", maxWidth: 340, display: "block", margin: "0 auto" }}>
      <defs>
        <radialGradient id="beadG" cx="35%" cy="30%">
          <stop offset="0%" stopColor={t.beadLight} stopOpacity="0.9" />
          <stop offset="60%" stopColor={t.bead} stopOpacity="1" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.8" />
        </radialGradient>
        <radialGradient id="beadActive" cx="35%" cy="30%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="40%" stopColor={t.highlight} stopOpacity="1" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.6" />
        </radialGradient>
        <radialGradient id="beadDone" cx="35%" cy="30%">
          <stop offset="0%" stopColor={t.beadLight} stopOpacity="0.5" />
          <stop offset="100%" stopColor={t.bead} stopOpacity="0.7" />
        </radialGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="softShadow">
          <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.5" />
        </filter>
      </defs>

      {/* Rope */}
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke="rgba(180,140,80,0.25)" strokeWidth="2.5" strokeDasharray="4 3" />
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke="rgba(180,140,80,0.1)" strokeWidth="5" />

      {Array.from({ length: beads }, (_, i) => {
        const angle = (i / beads) * Math.PI * 2 - Math.PI / 2;
        const x = cx + radius * Math.cos(angle);
        const y = cy + radius * Math.sin(angle);
        const beadCount = count % beads;
        const isActive = i === beadCount % beads;
        const isDone = count >= beads
          ? true
          : i < beadCount;

        const r = isActive ? 11 : 8;
        const fill = isActive ? "url(#beadActive)" : isDone ? "url(#beadDone)" : "url(#beadG)";

        return (
          <g key={i} filter={isActive ? "url(#glow)" : "url(#softShadow)"}>
            {isActive && (
              <circle cx={x} cy={y} r={16} fill={t.highlight} opacity="0.2" />
            )}
            <circle cx={x} cy={y} r={r} fill={fill} opacity={isDone ? 0.9 : 0.45} />
            {isActive && (
              <circle cx={x - 3} cy={y - 3} r={3} fill="rgba(255,255,255,0.7)" />
            )}
            {!isActive && (
              <circle cx={x - 2.5} cy={y - 2.5} r={2} fill="rgba(255,255,255,0.25)" />
            )}
          </g>
        );
      })}

      {/* Center connector bead */}
      <circle cx={cx} cy={cy - radius + 2} r={5} fill={t.highlight} opacity="0.8" />
    </svg>
  );
}

// ─── Particles ────────────────────────────────────────────────────────────────
function Particles() {
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {Array.from({ length: 20 }, (_, i) => (
        <div key={i} style={{
          position: "absolute",
          width: Math.random() * 6 + 2,
          height: Math.random() * 6 + 2,
          borderRadius: "50%",
          background: `hsl(${40 + Math.random() * 60}, 80%, 70%)`,
          left: `${Math.random() * 100}%`,
          top: `${Math.random() * 100}%`,
          animation: `floatUp ${1.5 + Math.random()}s ease-out forwards`,
          animationDelay: `${Math.random() * 0.8}s`,
          opacity: 0,
        }} />
      ))}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function Tasbih() {
  const saved = loadState();
  const [dhikrIdx, setDhikrIdx] = useState(saved?.dhikrIdx ?? 0);
  const [count, setCount] = useState(saved?.count ?? 0);
  const [theme, setTheme] = useState(saved?.theme ?? "emerald");
  const [soundType, setSoundType] = useState(saved?.soundType ?? "Wooden");
  const [volume, setVolume] = useState(saved?.volume ?? 0.6);
  const [vibration, setVibration] = useState(saved?.vibration ?? true);
  const [showComplete, setShowComplete] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDhikrMenu, setShowDhikrMenu] = useState(false);
  const [customTarget, setCustomTarget] = useState(saved?.customTarget ?? null);
  const [stats, setStats] = useState(saved?.stats ?? { lifetime: 0, streak: 0, today: 0, lastDate: null });
  const [activeTab, setActiveTab] = useState("counter"); // counter | stats
  const [animKey, setAnimKey] = useState(0);
  const [particles, setParticles] = useState(false);
  const [prevCount, setPrevCount] = useState(count);
  const touchStart = useRef(null);

  const dhikr = DHIKR_LIST[dhikrIdx];
  const target = customTarget ?? dhikr.target;
  const t = THEMES[theme];

  // Persist
  useEffect(() => {
    saveState({ dhikrIdx, count, theme, soundType, volume, vibration, customTarget, stats });
  }, [dhikrIdx, count, theme, soundType, volume, vibration, customTarget, stats]);

  const doCount = useCallback((delta = 1) => {
    setCount(prev => {
      const next = Math.max(0, prev + delta);
      if (delta > 0 && next <= target) {
        playBeadSound(soundType, volume);
        if (vibration) try { navigator.vibrate?.(10); } catch {}
        // Update stats
        setStats(s => {
          const today = new Date().toDateString();
          const isNewDay = s.lastDate !== today;
          return {
            lifetime: s.lifetime + 1,
            today: isNewDay ? 1 : s.today + 1,
            streak: isNewDay ? s.streak + 1 : s.streak,
            lastDate: today,
          };
        });
        if (next === target) {
          setTimeout(() => {
            playCompletionSound(volume);
            if (vibration) try { navigator.vibrate?.([100, 50, 100]); } catch {}
            setShowComplete(true);
            setParticles(true);
            setTimeout(() => setParticles(false), 2000);
          }, 100);
        }
        setAnimKey(k => k + 1);
      }
      setPrevCount(prev);
      return next;
    });
  }, [soundType, volume, vibration, target]);

  // Touch / swipe
  const onTouchStart = (e) => { touchStart.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (!touchStart.current) return;
    const dx = e.changedTouches[0].clientX - touchStart.current;
    if (Math.abs(dx) > 50) { doCount(dx > 0 ? 1 : -1); }
    touchStart.current = null;
  };
  const onTap = () => { doCount(1); };

  const reset = () => { setCount(0); setShowComplete(false); };
  const nextDhikr = () => {
    setDhikrIdx(i => (i + 1) % DHIKR_LIST.length);
    setCount(0);
    setShowComplete(false);
    setCustomTarget(null);
  };

  const progress = Math.min(count / target, 1);
  const pct = Math.round(progress * 100);

  return (
    <div style={{
      minHeight: "100dvh",
      background: t.bg,
      color: "#f8f9fa",
      fontFamily: "'Georgia', serif",
      position: "relative",
      overflow: "hidden",
      userSelect: "none",
      WebkitTapHighlightColor: "transparent",
    }}>
      <style>{`
        @keyframes floatUp {
          0% { transform: translateY(0) scale(1); opacity: 1; }
          100% { transform: translateY(-120px) scale(0.3); opacity: 0; }
        }
        @keyframes countPop {
          0% { transform: scale(1); }
          40% { transform: scale(1.18); }
          100% { transform: scale(1); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 0.6; }
          50% { opacity: 1; }
        }
        @keyframes slideUp {
          from { transform: translateY(40px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        @keyframes ringExpand {
          0% { transform: scale(0.5); opacity: 1; }
          100% { transform: scale(2); opacity: 0; }
        }
        .count-num { transition: color 0.3s; }
        .bead-row button { transition: all 0.15s; }
        .bead-row button:active { transform: scale(0.93); }
        .tap-btn:active { transform: scale(0.97); }
        input[type=range] {
          -webkit-appearance: none; appearance: none;
          height: 4px; border-radius: 2px;
          background: rgba(255,255,255,0.15);
          outline: none;
        }
        input[type=range]::-webkit-slider-thumb {
          -webkit-appearance: none; width: 16px; height: 16px;
          border-radius: 50%; background: #D4AF37; cursor: pointer;
        }
      `}</style>

      {/* Ambient glow */}
      <div style={{
        position: "fixed", top: -100, left: "50%", transform: "translateX(-50%)",
        width: 400, height: 400, borderRadius: "50%",
        background: `radial-gradient(circle, ${t.highlight}18 0%, transparent 70%)`,
        pointerEvents: "none",
      }} />

      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "16px 20px 8px",
        background: "rgba(255,255,255,0.03)",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        position: "relative", zIndex: 10,
      }}>
        <button onClick={() => setShowDhikrMenu(true)} style={{
          background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 10, padding: "6px 12px", color: "#fff", fontSize: 12,
          cursor: "pointer", backdropFilter: "blur(10px)",
        }}>
          ☰ Dhikr
        </button>
        <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: 2, color: t.highlight }}>
          تسبيح
        </div>
        <button onClick={() => setShowSettings(true)} style={{
          background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 10, padding: "6px 12px", color: "#fff", fontSize: 12,
          cursor: "pointer", backdropFilter: "blur(10px)",
        }}>
          ⚙ Settings
        </button>
      </div>

      {/* Tab bar */}
      <div style={{ display: "flex", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        {["counter", "stats"].map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} style={{
            flex: 1, padding: "10px 0", background: "none", border: "none",
            color: activeTab === tab ? t.highlight : "rgba(255,255,255,0.4)",
            fontSize: 13, fontWeight: 600, cursor: "pointer", letterSpacing: 1,
            textTransform: "uppercase",
            borderBottom: activeTab === tab ? `2px solid ${t.highlight}` : "2px solid transparent",
            transition: "all 0.2s",
          }}>
            {tab}
          </button>
        ))}
      </div>

      {activeTab === "counter" && (
        <div
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onClick={onTap}
          className="tap-btn"
          style={{ cursor: "pointer", paddingBottom: 24 }}
        >
          {/* Dhikr card */}
          <div style={{
            margin: "16px 16px 8px",
            background: "rgba(255,255,255,0.05)",
            backdropFilter: "blur(30px)",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 20, padding: "18px 20px",
            textAlign: "center", position: "relative",
            animation: "slideUp 0.4s ease",
          }}>
            <div style={{ color: "rgba(255,255,255,0.4)", fontSize: 11, letterSpacing: 2, marginBottom: 8 }}>
              NOW RECITING
            </div>
            <div style={{ fontSize: 28, color: dhikr.color, marginBottom: 6, lineHeight: 1.4 }}>
              {dhikr.arabic}
            </div>
            <div style={{ fontSize: 16, color: "rgba(255,255,255,0.8)", marginBottom: 2 }}>
              {dhikr.transliteration}
            </div>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", fontStyle: "italic" }}>
              {dhikr.translation}
            </div>
            {/* corner decorations */}
            <div style={{ position: "absolute", top: 10, left: 12, fontSize: 14, color: t.highlight, opacity: 0.4 }}>❋</div>
            <div style={{ position: "absolute", top: 10, right: 12, fontSize: 14, color: t.highlight, opacity: 0.4 }}>❋</div>
          </div>

          {/* Counter + ring */}
          <div style={{ position: "relative", textAlign: "center" }}>
            {/* Big count */}
            <div style={{
              position: "absolute", top: "50%", left: "50%",
              transform: "translate(-50%, -50%)",
              zIndex: 5, textAlign: "center", pointerEvents: "none",
            }}>
              <div
                key={animKey}
                className="count-num"
                style={{
                  fontSize: 52, fontWeight: 700, lineHeight: 1,
                  color: count === target ? t.highlight : "#fff",
                  animation: count !== prevCount ? "countPop 0.3s ease" : "none",
                  textShadow: count === target ? `0 0 30px ${t.highlight}` : "none",
                }}
              >
                {count}
              </div>
              <div style={{ fontSize: 14, color: "rgba(255,255,255,0.35)", marginTop: 4 }}>
                / {target}
              </div>
            </div>
            <BeadRing count={count} target={target} theme={theme} />
          </div>

          {/* Progress bar */}
          <div style={{ margin: "0 24px 12px", position: "relative" }}>
            <div style={{
              height: 4, borderRadius: 2,
              background: "rgba(255,255,255,0.08)",
              overflow: "hidden",
            }}>
              <div style={{
                height: "100%", borderRadius: 2,
                width: `${pct}%`,
                background: `linear-gradient(90deg, ${dhikr.color}, ${t.highlight})`,
                transition: "width 0.3s ease",
                boxShadow: `0 0 8px ${dhikr.color}80`,
              }} />
            </div>
            <div style={{ textAlign: "right", fontSize: 10, color: "rgba(255,255,255,0.3)", marginTop: 4 }}>
              {pct}%
            </div>
          </div>

          {/* Quick targets */}
          <div className="bead-row" style={{ display: "flex", gap: 8, padding: "0 16px 8px", justifyContent: "center" }}>
            {QUICK_TARGETS.map(q => (
              <button key={q} onClick={e => { e.stopPropagation(); setCustomTarget(q); setCount(0); }} style={{
                padding: "6px 12px", borderRadius: 20, fontSize: 12, cursor: "pointer",
                background: target === q && !dhikr.target !== q ? `${t.highlight}30` : "rgba(255,255,255,0.06)",
                border: `1px solid ${target === q ? t.highlight : "rgba(255,255,255,0.1)"}`,
                color: target === q ? t.highlight : "rgba(255,255,255,0.6)",
                fontWeight: target === q ? 700 : 400,
              }}>
                {q}
              </button>
            ))}
            <button onClick={e => { e.stopPropagation(); setCustomTarget(null); setCount(0); }} style={{
              padding: "6px 12px", borderRadius: 20, fontSize: 12, cursor: "pointer",
              background: !customTarget ? `${t.highlight}20` : "rgba(255,255,255,0.06)",
              border: `1px solid ${!customTarget ? t.highlight : "rgba(255,255,255,0.1)"}`,
              color: !customTarget ? t.highlight : "rgba(255,255,255,0.5)",
            }}>
              Auto
            </button>
          </div>

          {/* Minus & Reset controls */}
          <div style={{ display: "flex", gap: 12, padding: "0 24px", justifyContent: "center" }}>
            <button onClick={e => { e.stopPropagation(); doCount(-1); }} style={{
              flex: 1, padding: "12px 0", borderRadius: 14, fontSize: 18,
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.6)", cursor: "pointer",
            }}>
              −
            </button>
            <button onClick={e => { e.stopPropagation(); reset(); }} style={{
              flex: 1, padding: "12px 0", borderRadius: 14, fontSize: 13,
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.5)", cursor: "pointer", letterSpacing: 1,
            }}>
              RESET
            </button>
          </div>

          <div style={{ textAlign: "center", marginTop: 14, color: "rgba(255,255,255,0.2)", fontSize: 11, letterSpacing: 1 }}>
            TAP ANYWHERE · SWIPE LEFT / RIGHT
          </div>
        </div>
      )}

      {activeTab === "stats" && (
        <div style={{ padding: 16, animation: "slideUp 0.3s ease" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
            {[
              { label: "Today", value: stats.today.toLocaleString(), icon: "☀️" },
              { label: "Streak", value: `${stats.streak}d`, icon: "🔥" },
              { label: "Lifetime", value: stats.lifetime.toLocaleString(), icon: "∞" },
              { label: "Current", value: `${count}/${target}`, icon: "📿" },
            ].map(({ label, value, icon }) => (
              <div key={label} style={{
                background: "rgba(255,255,255,0.05)",
                backdropFilter: "blur(20px)",
                border: "1px solid rgba(255,255,255,0.1)",
                borderRadius: 16, padding: "18px 16px", textAlign: "center",
              }}>
                <div style={{ fontSize: 24, marginBottom: 6 }}>{icon}</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: t.highlight }}>{value}</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 2, letterSpacing: 1 }}>{label.toUpperCase()}</div>
              </div>
            ))}
          </div>
          <div style={{
            background: "rgba(255,255,255,0.04)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 16, padding: 20, textAlign: "center",
          }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>🔥</div>
            <div style={{ fontSize: 32, fontWeight: 700, color: t.highlight }}>{stats.streak} Day Streak</div>
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)", marginTop: 4 }}>Keep up the spiritual journey</div>
          </div>
          <button
            onClick={() => { if (confirm("Reset all statistics?")) setStats({ lifetime: 0, streak: 0, today: 0, lastDate: null }); }}
            style={{
              width: "100%", marginTop: 16, padding: "14px 0", borderRadius: 14,
              background: "rgba(255,60,60,0.08)", border: "1px solid rgba(255,60,60,0.2)",
              color: "rgba(255,100,100,0.8)", fontSize: 14, cursor: "pointer", letterSpacing: 1,
            }}
          >
            Reset Statistics
          </button>
        </div>
      )}

      {/* ─── Dhikr Menu Modal ─── */}
      {showDhikrMenu && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 100,
          background: "rgba(0,0,0,0.7)", backdropFilter: "blur(10px)",
          display: "flex", flexDirection: "column", justifyContent: "flex-end",
        }} onClick={() => setShowDhikrMenu(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            background: "#0F172A",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "24px 24px 0 0", padding: "24px 20px 40px",
            animation: "slideUp 0.3s ease",
          }}>
            <div style={{ textAlign: "center", color: t.highlight, marginBottom: 20, fontSize: 14, letterSpacing: 2 }}>SELECT DHIKR</div>
            {DHIKR_LIST.map((d, i) => (
              <button key={d.id} onClick={() => { setDhikrIdx(i); setCount(0); setCustomTarget(null); setShowDhikrMenu(false); }} style={{
                width: "100%", marginBottom: 10, padding: "14px 16px",
                borderRadius: 14, textAlign: "left", cursor: "pointer",
                background: dhikrIdx === i ? `${d.color}20` : "rgba(255,255,255,0.04)",
                border: `1px solid ${dhikrIdx === i ? d.color : "rgba(255,255,255,0.08)"}`,
                display: "flex", justifyContent: "space-between", alignItems: "center",
              }}>
                <div>
                  <div style={{ fontSize: 18, color: d.color }}>{d.arabic}</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>{d.transliteration} · {d.translation}</div>
                </div>
                <div style={{ fontSize: 13, color: "rgba(255,255,255,0.4)" }}>×{d.target}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ─── Settings Modal ─── */}
      {showSettings && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 100,
          background: "rgba(0,0,0,0.7)", backdropFilter: "blur(10px)",
          display: "flex", flexDirection: "column", justifyContent: "flex-end",
        }} onClick={() => setShowSettings(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            background: "#0F172A",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "24px 24px 0 0", padding: "24px 20px 40px",
            animation: "slideUp 0.3s ease",
            maxHeight: "80vh", overflowY: "auto",
          }}>
            <div style={{ textAlign: "center", color: t.highlight, marginBottom: 20, fontSize: 14, letterSpacing: 2 }}>SETTINGS</div>

            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, letterSpacing: 2, marginBottom: 10 }}>THEME</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 20 }}>
              {Object.entries(THEMES).map(([key, th]) => (
                <button key={key} onClick={() => setTheme(key)} style={{
                  padding: "10px 12px", borderRadius: 12, cursor: "pointer",
                  background: theme === key ? `${th.highlight}20` : "rgba(255,255,255,0.04)",
                  border: `1px solid ${theme === key ? th.highlight : "rgba(255,255,255,0.08)"}`,
                  color: theme === key ? th.highlight : "rgba(255,255,255,0.6)",
                  fontSize: 12, display: "flex", alignItems: "center", gap: 8,
                }}>
                  <div style={{ width: 12, height: 12, borderRadius: "50%", background: th.bead, border: `2px solid ${th.highlight}` }} />
                  {th.name}
                </button>
              ))}
            </div>

            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, letterSpacing: 2, marginBottom: 10 }}>SOUND</div>
            <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
              {SOUND_TYPES.map(s => (
                <button key={s} onClick={() => setSoundType(s)} style={{
                  padding: "8px 14px", borderRadius: 20, cursor: "pointer", fontSize: 13,
                  background: soundType === s ? `${t.highlight}25` : "rgba(255,255,255,0.05)",
                  border: `1px solid ${soundType === s ? t.highlight : "rgba(255,255,255,0.1)"}`,
                  color: soundType === s ? t.highlight : "rgba(255,255,255,0.6)",
                }}>
                  {s}
                </button>
              ))}
            </div>

            <div style={{ color: "rgba(255,255,255,0.5)", fontSize: 11, letterSpacing: 2, marginBottom: 8 }}>VOLUME</div>
            <input type="range" min={0} max={1} step={0.05} value={volume}
              onChange={e => setVolume(Number(e.target.value))}
              style={{ width: "100%", marginBottom: 20 }} />

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 14, color: "#fff" }}>Haptic Feedback</div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>Vibrate on tap</div>
              </div>
              <button onClick={() => setVibration(v => !v)} style={{
                width: 48, height: 28, borderRadius: 14, border: "none", cursor: "pointer",
                background: vibration ? t.highlight : "rgba(255,255,255,0.15)",
                position: "relative", transition: "background 0.2s",
              }}>
                <div style={{
                  position: "absolute", top: 4, left: vibration ? 22 : 4,
                  width: 20, height: 20, borderRadius: "50%", background: "#fff",
                  transition: "left 0.2s",
                }} />
              </button>
            </div>

            <button onClick={() => setShowSettings(false)} style={{
              width: "100%", padding: "14px 0", borderRadius: 14, cursor: "pointer",
              background: `${t.highlight}20`, border: `1px solid ${t.highlight}50`,
              color: t.highlight, fontSize: 14, fontWeight: 600, letterSpacing: 1,
            }}>
              Done
            </button>
          </div>
        </div>
      )}

      {/* ─── Completion Modal ─── */}
      {showComplete && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 200,
          background: "rgba(0,0,0,0.8)", backdropFilter: "blur(20px)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          {particles && <Particles />}
          <div style={{
            background: "rgba(15,23,42,0.95)",
            border: `1px solid ${t.highlight}50`,
            borderRadius: 28, padding: "40px 32px",
            textAlign: "center", maxWidth: 320, width: "90%",
            boxShadow: `0 0 60px ${t.highlight}30`,
            animation: "slideUp 0.4s ease",
            position: "relative", overflow: "hidden",
          }}>
            <div style={{
              position: "absolute", inset: 0, borderRadius: 28,
              background: `radial-gradient(circle, ${t.highlight}08 0%, transparent 70%)`,
            }} />
            <div style={{ fontSize: 48, marginBottom: 12 }}>✨</div>
            <div style={{ fontSize: 28, color: t.highlight, marginBottom: 6 }}>ٱلْحَمْدُ لِلَّٰهِ</div>
            <div style={{ fontSize: 20, color: "#fff", fontWeight: 700, marginBottom: 4 }}>Alhamdulillah</div>
            <div style={{ fontSize: 14, color: "rgba(255,255,255,0.5)", marginBottom: 28 }}>
              You've completed {target} {dhikr.transliteration}
            </div>

            {/* Next suggestion */}
            {dhikrIdx < DHIKR_LIST.length - 1 && (
              <button onClick={() => { nextDhikr(); }} style={{
                width: "100%", padding: "14px 0", borderRadius: 14, cursor: "pointer",
                background: `${t.highlight}25`, border: `1px solid ${t.highlight}60`,
                color: t.highlight, fontSize: 15, fontWeight: 700, marginBottom: 10,
              }}>
                Next → {DHIKR_LIST[dhikrIdx + 1].transliteration}
              </button>
            )}
            <button onClick={reset} style={{
              width: "100%", padding: "12px 0", borderRadius: 14, cursor: "pointer",
              background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)",
              color: "rgba(255,255,255,0.7)", fontSize: 14,
            }}>
              Repeat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
