/**
 * Effekte beim Durchgehen der Partie: Partikel-Explosion, Schockwelle und Banner für
 * brillante/großartige Züge, Wackeln + roter Rand für Patzer, Konfetti bei Matt.
 * Alles in CSS/DOM, keine Bibliothek. Bei „Bewegung reduzieren“ nur dezente Varianten.
 */
import { MoveClassification as C } from "@/types/enums";
import { Box, Typography } from "@mui/material";
import { memo, useMemo } from "react";

const TEAL = "#1baca6";

interface BurstProps {
  x: number;
  y: number;
  count: number;
  colors: string[];
  spread: number;
  seed: number;
  glyphs?: string[];
}

const rand = (seed: number) => {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

/** Partikel, die vom Feld aus wegfliegen und mit „Schwerkraft“ fallen. */
const Burst = memo(function Burst({
  x,
  y,
  count,
  colors,
  spread,
  seed,
  glyphs,
}: BurstProps) {
  const parts = useMemo(() => {
    const r = rand(seed * 9973 + 17);
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + r() * 0.6;
      const dist = spread * (0.45 + r() * 0.75);
      return {
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist - spread * 0.25,
        fall: spread * (0.35 + r() * 0.5),
        size: 4 + r() * 7,
        color: colors[i % colors.length],
        delay: r() * 0.12,
        dur: 0.85 + r() * 0.6,
        rot: (r() - 0.5) * 720,
        glyph: glyphs && r() < 0.35 ? glyphs[i % glyphs.length] : null,
        round: r() < 0.5,
      };
    });
  }, [count, colors, spread, seed, glyphs]);

  return (
    <>
      {parts.map((p, i) => (
        <Box
          key={i}
          sx={{
            position: "absolute",
            left: x,
            top: y,
            width: p.glyph ? "auto" : p.size,
            height: p.glyph ? "auto" : p.size,
            ml: p.glyph ? 0 : `${-p.size / 2}px`,
            mt: p.glyph ? 0 : `${-p.size / 2}px`,
            backgroundColor: p.glyph ? "transparent" : p.color,
            color: p.color,
            borderRadius: p.round ? "50%" : "2px",
            fontWeight: 900,
            fontSize: 13 + p.size,
            lineHeight: 1,
            boxShadow: p.glyph ? "none" : `0 0 8px ${p.color}`,
            textShadow: p.glyph ? `0 0 8px ${p.color}` : "none",
            opacity: 0,
            "--dx": `${p.dx}px`,
            "--dy": `${p.dy}px`,
            "--fall": `${p.fall}px`,
            "--rot": `${p.rot}deg`,
            animation: `particle ${p.dur}s cubic-bezier(.15,.7,.35,1) ${p.delay}s forwards`,
            "@keyframes particle": {
              "0%": {
                opacity: 1,
                transform:
                  "translate(-50%,-50%) translate(0,0) scale(0.4) rotate(0)",
              },
              "45%": {
                opacity: 1,
                transform:
                  "translate(-50%,-50%) translate(var(--dx), var(--dy)) scale(1) rotate(calc(var(--rot) * .5))",
              },
              "100%": {
                opacity: 0,
                transform:
                  "translate(-50%,-50%) translate(var(--dx), calc(var(--dy) + var(--fall))) scale(0.6) rotate(var(--rot))",
              },
            },
          }}
        >
          {p.glyph}
        </Box>
      ))}
    </>
  );
});

const Shockwave = ({
  x,
  y,
  color,
  size,
  delay = 0,
}: {
  x: number;
  y: number;
  color: string;
  size: number;
  delay?: number;
}) => (
  <Box
    sx={{
      position: "absolute",
      left: x,
      top: y,
      width: size,
      height: size,
      ml: `${-size / 2}px`,
      mt: `${-size / 2}px`,
      borderRadius: "50%",
      border: `3px solid ${color}`,
      boxShadow: `0 0 18px ${color}, inset 0 0 12px ${color}`,
      opacity: 0,
      animation: `shock 0.75s ease-out ${delay}s forwards`,
      "@keyframes shock": {
        "0%": { opacity: 0.95, transform: "scale(0.2)" },
        "100%": { opacity: 0, transform: "scale(4.5)" },
      },
    }}
  />
);

const Banner = ({
  text,
  gradient,
  glow,
}: {
  text: string;
  gradient: string;
  glow: string;
}) => (
  <Box
    sx={{
      position: "absolute",
      inset: 0,
      display: "grid",
      placeItems: "center",
      animation: "bannerLife 1.6s ease forwards",
      "@keyframes bannerLife": {
        "0%": { opacity: 0, transform: "scale(0.3) rotate(-8deg)" },
        "18%": { opacity: 1, transform: "scale(1.12) rotate(2deg)" },
        "28%": { transform: "scale(1) rotate(0)" },
        "75%": { opacity: 1, transform: "scale(1.02)" },
        "100%": { opacity: 0, transform: "scale(1.25) translateY(-20px)" },
      },
    }}
  >
    <Typography
      component="div"
      sx={{
        fontSize: "clamp(30px, 11vw, 52px)",
        fontWeight: 900,
        fontStyle: "italic",
        letterSpacing: 1,
        textTransform: "uppercase",
        background: gradient,
        backgroundSize: "250% 100%",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
        WebkitTextStroke: "1px rgba(255,255,255,0.35)",
        filter: `drop-shadow(0 0 14px ${glow}) drop-shadow(0 4px 2px rgba(0,0,0,0.6))`,
        animation: "shine 1.2s linear 0.15s",
        "@keyframes shine": {
          from: { backgroundPosition: "100% 0" },
          to: { backgroundPosition: "-50% 0" },
        },
      }}
    >
      {text}
    </Typography>
  </Box>
);

const Flash = ({ color, vignette }: { color: string; vignette?: boolean }) => (
  <Box
    sx={{
      position: "absolute",
      inset: 0,
      borderRadius: "6px",
      background: vignette
        ? `radial-gradient(ellipse at center, transparent 45%, ${color} 100%)`
        : `radial-gradient(circle at center, ${color} 0%, transparent 70%)`,
      opacity: 0,
      animation: "flash 0.9s ease-out forwards",
      "@keyframes flash": {
        "0%": { opacity: 0 },
        "15%": { opacity: 1 },
        "100%": { opacity: 0 },
      },
    }}
  />
);

export interface MoveEffectProps {
  classification?: C;
  isMate?: boolean;
  /** Matt durch den Nutzer (Konfetti) oder gegen ihn (gedämpft) */
  mateByUser?: boolean;
  /** Pixel-Mittelpunkt des Zielfeldes */
  x: number;
  y: number;
  squareSize: number;
  boardSize: number;
  effectKey: number;
  reducedMotion: boolean;
}

/** Effekt-Ebene für den gerade gezeigten Zug. Wird per `key` neu gestartet. */
export function MoveEffect({
  classification,
  isMate,
  mateByUser = true,
  x,
  y,
  squareSize,
  boardSize,
  effectKey,
  reducedMotion,
}: MoveEffectProps) {
  if (!classification && !isMate) return null;

  if (isMate && !mateByUser) {
    return (
      <>
        <Flash color="rgba(20,20,20,0.75)" vignette />
        <Banner
          text="Schachmatt"
          gradient="linear-gradient(100deg,#9a9794 20%,#ffffff 45%,#7a7774 65%)"
          glow="rgba(0,0,0,0.9)"
        />
      </>
    );
  }

  if (isMate) {
    return (
      <>
        <Flash color="rgba(255,210,80,0.35)" />
        {!reducedMotion && (
          <Burst
            x={boardSize / 2}
            y={boardSize / 2}
            count={60}
            spread={boardSize * 0.55}
            seed={effectKey}
            colors={["#ffd34d", "#81b64c", "#1baca6", "#ffffff", "#fa412d"]}
          />
        )}
        <Banner
          text="Schachmatt!"
          gradient="linear-gradient(100deg,#ffe08a 20%,#fff 40%,#ffb938 60%)"
          glow="rgba(255,200,60,0.8)"
        />
      </>
    );
  }

  switch (classification) {
    case C.Brilliant:
      return (
        <>
          <Flash color="rgba(38,224,216,0.45)" />
          <Shockwave x={x} y={y} color="#26e0d8" size={squareSize} />
          <Shockwave
            x={x}
            y={y}
            color="#ffffff"
            size={squareSize * 0.8}
            delay={0.12}
          />
          {!reducedMotion && (
            <>
              <Burst
                x={x}
                y={y}
                count={34}
                spread={squareSize * 3.4}
                seed={effectKey}
                colors={[TEAL, "#26e0d8", "#bffaf6", "#ffffff"]}
                glyphs={["!!", "✦", "★"]}
              />
              <Burst
                x={x}
                y={y}
                count={14}
                spread={squareSize * 1.8}
                seed={effectKey + 7}
                colors={["#ffffff", "#7ff5ee"]}
              />
            </>
          )}
          <Banner
            text="Brillant!!"
            gradient={`linear-gradient(100deg,${TEAL} 20%,#e9fffe 42%,#26e0d8 60%,${TEAL} 80%)`}
            glow="rgba(38,224,216,0.9)"
          />
        </>
      );
    case C.Great:
      return (
        <>
          <Flash color="rgba(116,155,191,0.35)" />
          <Shockwave x={x} y={y} color="#8fb8e0" size={squareSize} />
          {!reducedMotion && (
            <Burst
              x={x}
              y={y}
              count={16}
              spread={squareSize * 2.2}
              seed={effectKey}
              colors={["#749bbf", "#b9d6f2", "#ffffff"]}
              glyphs={["!"]}
            />
          )}
          <Banner
            text="Großartig!"
            gradient="linear-gradient(100deg,#749bbf 20%,#ffffff 45%,#9cc3e8 65%)"
            glow="rgba(116,155,191,0.9)"
          />
        </>
      );
    case C.Best:
      return <Shockwave x={x} y={y} color="#81b64c" size={squareSize * 0.9} />;
    case C.Blunder:
      return (
        <>
          <Flash color="rgba(250,65,45,0.55)" vignette />
          {!reducedMotion && (
            <Burst
              x={x}
              y={y}
              count={10}
              spread={squareSize * 1.2}
              seed={effectKey}
              colors={["#fa412d", "#ff8a7a"]}
              glyphs={["?"]}
            />
          )}
        </>
      );
    case C.Mistake:
      return <Flash color="rgba(255,164,89,0.4)" vignette />;
    case C.Miss:
      return <Flash color="rgba(255,119,105,0.4)" vignette />;
    default:
      return null;
  }
}

/** Wackel-Animation fürs Brett (Patzer/Verpasst). */
export const shakeSx = (classification?: C, reducedMotion?: boolean) =>
  !reducedMotion && (classification === C.Blunder || classification === C.Miss)
    ? {
        animation: `boardShake ${classification === C.Blunder ? 0.5 : 0.35}s cubic-bezier(.36,.07,.19,.97) both`,
        "@keyframes boardShake": {
          "10%, 90%": { transform: "translateX(-2px)" },
          "20%, 80%": { transform: "translateX(4px)" },
          "30%, 50%, 70%": { transform: "translateX(-7px)" },
          "40%, 60%": { transform: "translateX(7px)" },
        },
      }
    : {};

// ---------------------------------------------------------------------------
// Sounds (per WebAudio erzeugt – keine Dateien) und Vibration

let ctx: AudioContext | null = null;
const audio = () => {
  if (typeof window === "undefined") return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
  return ctx;
};

const tone = (
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gain: number,
  slideTo?: number
) => {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + start;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
};

export const playClassificationSound = (
  classification?: C,
  isMate?: boolean
) => {
  try {
    if (isMate) {
      [523, 659, 784, 1047].forEach((f, i) =>
        tone(f, i * 0.09, 0.35, "triangle", 0.12)
      );
      return;
    }
    switch (classification) {
      case C.Brilliant:
        [784, 988, 1175, 1568, 1976].forEach((f, i) =>
          tone(f, i * 0.065, 0.5, "sine", 0.11)
        );
        tone(2637, 0.33, 0.6, "sine", 0.05);
        break;
      case C.Great:
        [659, 880, 1175].forEach((f, i) =>
          tone(f, i * 0.07, 0.35, "sine", 0.1)
        );
        break;
      case C.Blunder:
        tone(220, 0, 0.45, "sawtooth", 0.06, 90);
        tone(110, 0.02, 0.5, "sine", 0.12, 60);
        break;
      case C.Miss:
      case C.Mistake:
        tone(330, 0, 0.25, "triangle", 0.07, 220);
        break;
    }
  } catch {
    /* Audio nicht verfügbar */
  }
};

export const vibrateFor = (classification?: C) => {
  if (typeof navigator === "undefined" || !navigator.vibrate) return;
  if (classification === C.Brilliant) navigator.vibrate([25, 40, 25, 40, 60]);
  else if (classification === C.Great) navigator.vibrate([20, 30, 20]);
  else if (classification === C.Blunder) navigator.vibrate(90);
};
