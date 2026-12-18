/**
 * Effekte beim Durchgehen der Partie. Brillant und Patzer haben je vier Varianten,
 * die reihum wechseln (Explosion, Supernova, Kristall, Polarlicht bzw. Erdbeben, Riss,
 * Absturz, Alarm). Matt: Konfetti. Großartig bekommt bewusst keinen Effekt.
 * Alles in CSS/DOM, keine Bibliothek. Bei „Bewegung reduzieren“ nur dezente Varianten.
 */
import { MoveClassification as C } from "@/types/enums";
import { Box, Typography } from "@mui/material";
import { memo, ReactNode, useEffect, useMemo, useState } from "react";
import { tx } from "@/lib/i18n";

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

type BannerStyle = "pop" | "slide" | "drop" | "letters";

const Banner = ({
  text,
  gradient,
  glow,
  style = "pop",
}: {
  text: string;
  gradient: string;
  glow: string;
  style?: BannerStyle;
}) => {
  const textSx = {
    fontSize: "clamp(30px, 11vw, 52px)",
    fontWeight: 900,
    fontStyle: "italic",
    letterSpacing: 1,
    textTransform: "uppercase" as const,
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
  };

  const life = {
    pop: {
      animation: "bannerPop 1.6s ease forwards",
      "@keyframes bannerPop": {
        "0%": { opacity: 0, transform: "scale(0.3) rotate(-8deg)" },
        "18%": { opacity: 1, transform: "scale(1.12) rotate(2deg)" },
        "28%": { transform: "scale(1) rotate(0)" },
        "75%": { opacity: 1, transform: "scale(1.02)" },
        "100%": { opacity: 0, transform: "scale(1.25) translateY(-20px)" },
      },
    },
    slide: {
      animation: "bannerSlide 1.7s cubic-bezier(.2,.9,.3,1) forwards",
      "@keyframes bannerSlide": {
        "0%": { opacity: 0, transform: "translateX(-120%) skewX(-25deg)" },
        "22%": { opacity: 1, transform: "translateX(6%) skewX(8deg)" },
        "32%": { transform: "translateX(0) skewX(0)" },
        "72%": { opacity: 1, transform: "translateX(0) skewX(0)" },
        "100%": { opacity: 0, transform: "translateX(120%) skewX(-25deg)" },
      },
    },
    drop: {
      animation: "bannerDrop 1.7s ease forwards",
      "@keyframes bannerDrop": {
        "0%": { opacity: 0, transform: "translateY(-160%) scale(1.3)" },
        "20%": { opacity: 1, transform: "translateY(8%) scale(0.95)" },
        "28%": { transform: "translateY(-4%) scale(1.03)" },
        "34%": { transform: "translateY(0) scale(1)" },
        "75%": { opacity: 1, transform: "translateY(0)" },
        "100%": { opacity: 0, transform: "translateY(40%) scale(0.9)" },
      },
    },
    letters: {
      animation: "bannerFade 1.8s ease forwards",
      "@keyframes bannerFade": {
        "0%, 80%": { opacity: 1 },
        "100%": { opacity: 0, transform: "scale(1.15)" },
      },
    },
  }[style];

  return (
    <Box
      sx={{
        position: "absolute",
        inset: 0,
        display: "grid",
        placeItems: "center",
        pointerEvents: "none",
        ...life,
      }}
    >
      {style === "letters" ? (
        <Box display="flex">
          {Array.from(text).map((ch, i) => (
            <Typography
              key={i}
              component="span"
              sx={{
                ...textSx,
                whiteSpace: "pre",
                display: "inline-block",
                opacity: 0,
                animation: `letterPop 0.45s cubic-bezier(.2,1.8,.4,1) ${0.05 + i * 0.055}s forwards, shine 1.2s linear 0.6s`,
                "@keyframes letterPop": {
                  "0%": {
                    opacity: 0,
                    transform: "translateY(40px) scale(0.2) rotate(-30deg)",
                  },
                  "100%": {
                    opacity: 1,
                    transform: "translateY(0) scale(1) rotate(0)",
                  },
                },
              }}
            >
              {ch}
            </Typography>
          ))}
        </Box>
      ) : (
        <Typography component="div" sx={textSx}>
          {text}
        </Typography>
      )}
    </Box>
  );
};

const Flash = ({
  color,
  vignette,
  pulses = 1,
}: {
  color: string;
  vignette?: boolean;
  pulses?: number;
}) => (
  <Box
    sx={{
      position: "absolute",
      inset: 0,
      borderRadius: "6px",
      pointerEvents: "none",
      background: vignette
        ? `radial-gradient(ellipse at center, transparent 45%, ${color} 100%)`
        : `radial-gradient(circle at center, ${color} 0%, transparent 70%)`,
      opacity: 0,
      animation: `flash ${pulses > 1 ? 0.5 : 0.9}s ease-out ${pulses} forwards`,
      "@keyframes flash": {
        "0%": { opacity: 0 },
        "15%": { opacity: 1 },
        "100%": { opacity: 0 },
      },
    }}
  />
);

/** Ausschnitt in Brettgröße – was darin passiert, bleibt auf dem Brett */
const Clip = ({ children }: { children: ReactNode }) => (
  <Box
    sx={{
      position: "absolute",
      inset: 0,
      overflow: "hidden",
      borderRadius: "6px",
      pointerEvents: "none",
    }}
  >
    {children}
  </Box>
);

/** Drehende Lichtstrahlen um das Feld */
const Rays = ({
  x,
  y,
  size,
  color,
}: {
  x: number;
  y: number;
  size: number;
  color: string;
}) => (
  <Box
    sx={{
      position: "absolute",
      left: x - size / 2,
      top: y - size / 2,
      width: size,
      height: size,
      borderRadius: "50%",
      background: `repeating-conic-gradient(from 0deg, ${color} 0deg 7deg, transparent 7deg 24deg)`,
      WebkitMaskImage: "radial-gradient(circle, #000 8%, transparent 68%)",
      maskImage: "radial-gradient(circle, #000 8%, transparent 68%)",
      opacity: 0,
      animation: "raysSpin 1.7s ease-out forwards",
      "@keyframes raysSpin": {
        "0%": { opacity: 0, transform: "scale(0.2) rotate(0deg)" },
        "20%": { opacity: 0.95 },
        "100%": { opacity: 0, transform: "scale(1.25) rotate(110deg)" },
      },
    }}
  />
);

/** Funkelnde Sterne verteilt übers Brett */
const Sparkles = ({
  boardSize,
  seed,
  color,
  count = 14,
}: {
  boardSize: number;
  seed: number;
  color: string;
  count?: number;
}) => {
  const stars = useMemo(() => {
    const r = rand(seed * 31 + 5);
    return Array.from({ length: count }, () => ({
      left: r() * boardSize,
      top: r() * boardSize,
      size: 10 + r() * 16,
      delay: 0.1 + r() * 0.9,
    }));
  }, [boardSize, seed, count]);
  return (
    <>
      {stars.map((s, i) => (
        <Box
          key={i}
          sx={{
            position: "absolute",
            left: s.left,
            top: s.top,
            fontSize: s.size,
            lineHeight: 1,
            color: "#fff",
            textShadow: `0 0 10px ${color}, 0 0 4px ${color}`,
            opacity: 0,
            animation: `twinkle 0.7s ease-in-out ${s.delay}s forwards`,
            "@keyframes twinkle": {
              "0%": {
                opacity: 0,
                transform: "translate(-50%,-50%) scale(0) rotate(0)",
              },
              "50%": {
                opacity: 1,
                transform: "translate(-50%,-50%) scale(1) rotate(90deg)",
              },
              "100%": {
                opacity: 0,
                transform: "translate(-50%,-50%) scale(0) rotate(180deg)",
              },
            },
          }}
        >
          ✦
        </Box>
      ))}
    </>
  );
};

/** Kristallsplitter, die geradlinig vom Feld wegschießen */
const Shards = ({
  x,
  y,
  spread,
  seed,
  colors,
  count = 18,
}: {
  x: number;
  y: number;
  spread: number;
  seed: number;
  colors: string[];
  count?: number;
}) => {
  const shards = useMemo(() => {
    const r = rand(seed * 17 + 3);
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * 360 + r() * 14;
      return {
        angle,
        dist: spread * (0.6 + r() * 0.6),
        w: 5 + r() * 6,
        h: 14 + r() * 18,
        color: colors[i % colors.length],
        delay: r() * 0.08,
      };
    });
  }, [spread, seed, colors, count]);
  return (
    <>
      {shards.map((s, i) => (
        <Box
          key={i}
          sx={{
            position: "absolute",
            left: x,
            top: y,
            width: 0,
            height: 0,
            transform: `rotate(${s.angle}deg)`,
          }}
        >
          <Box
            sx={{
              position: "absolute",
              width: s.w,
              height: s.h,
              ml: `${-s.w / 2}px`,
              mt: `${-s.h / 2}px`,
              clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)",
              background: `linear-gradient(180deg, #fff, ${s.color})`,
              filter: `drop-shadow(0 0 6px ${s.color})`,
              opacity: 0,
              "--dist": `${-s.dist}px`,
              animation: `shard 0.9s cubic-bezier(.1,.8,.3,1) ${s.delay}s forwards`,
              "@keyframes shard": {
                "0%": { opacity: 1, transform: "translateY(0) scaleY(0.3)" },
                "60%": { opacity: 1 },
                "100%": {
                  opacity: 0,
                  transform: "translateY(var(--dist)) scaleY(1)",
                },
              },
            }}
          />
        </Box>
      ))}
    </>
  );
};

/** Großes Symbol, das sich vom Feld aus aufbläht und verblasst */
const Ghost = ({
  x,
  y,
  text,
  color,
  size,
}: {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
}) => (
  <Box
    sx={{
      position: "absolute",
      left: x,
      top: y,
      fontSize: size,
      fontWeight: 900,
      lineHeight: 1,
      color,
      textShadow: `0 0 18px ${color}`,
      opacity: 0,
      animation: "ghost 1.1s ease-out forwards",
      "@keyframes ghost": {
        "0%": { opacity: 0.95, transform: "translate(-50%,-50%) scale(0.5)" },
        "100%": { opacity: 0, transform: "translate(-50%,-50%) scale(4)" },
      },
    }}
  >
    {text}
  </Box>
);

/** Lichtband, das diagonal übers Brett fährt */
const Sweep = ({ color, delay = 0 }: { color: string; delay?: number }) => (
  <Box
    sx={{
      position: "absolute",
      top: "-50%",
      left: "-50%",
      width: "200%",
      height: "200%",
      background: `linear-gradient(115deg, transparent 40%, ${color} 48%, rgba(255,255,255,0.85) 50%, ${color} 52%, transparent 60%)`,
      opacity: 0,
      animation: `sweep 1.1s ease-in-out ${delay}s forwards`,
      "@keyframes sweep": {
        "0%": { opacity: 1, transform: "translate(-45%, -20%)" },
        "100%": { opacity: 1, transform: "translate(45%, 20%)" },
      },
    }}
  />
);

/** Glühende Funken, die nach oben steigen */
const Embers = ({
  boardSize,
  seed,
  colors,
  count = 26,
}: {
  boardSize: number;
  seed: number;
  colors: string[];
  count?: number;
}) => {
  const parts = useMemo(() => {
    const r = rand(seed * 13 + 11);
    return Array.from({ length: count }, (_, i) => ({
      left: r() * boardSize,
      size: 3 + r() * 6,
      rise: boardSize * (0.4 + r() * 0.6),
      drift: (r() - 0.5) * 60,
      delay: r() * 0.6,
      dur: 1 + r() * 0.7,
      color: colors[i % colors.length],
    }));
  }, [boardSize, seed, colors, count]);
  return (
    <>
      {parts.map((p, i) => (
        <Box
          key={i}
          sx={{
            position: "absolute",
            left: p.left,
            top: boardSize,
            width: p.size,
            height: p.size,
            borderRadius: "50%",
            backgroundColor: p.color,
            boxShadow: `0 0 10px ${p.color}`,
            opacity: 0,
            "--rise": `${-p.rise}px`,
            "--drift": `${p.drift}px`,
            animation: `ember ${p.dur}s ease-out ${p.delay}s forwards`,
            "@keyframes ember": {
              "0%": { opacity: 0, transform: "translate(0,0)" },
              "15%": { opacity: 1 },
              "100%": {
                opacity: 0,
                transform: "translate(var(--drift), var(--rise))",
              },
            },
          }}
        />
      ))}
    </>
  );
};

/** Risse im Brett, vom Feld aus */
const Cracks = ({
  x,
  y,
  boardSize,
  seed,
}: {
  x: number;
  y: number;
  boardSize: number;
  seed: number;
}) => {
  const paths = useMemo(() => {
    const r = rand(seed * 7 + 19);
    return Array.from({ length: 7 }, (_, i) => {
      const angle = (i / 7) * Math.PI * 2 + r() * 0.7;
      let px = x;
      let py = y;
      let d = `M${px.toFixed(1)} ${py.toFixed(1)}`;
      const steps = 4 + Math.floor(r() * 3);
      const len = boardSize * (0.25 + r() * 0.35);
      for (let s = 0; s < steps; s++) {
        const a = angle + (r() - 0.5) * 0.9;
        px += (Math.cos(a) * len) / steps;
        py += (Math.sin(a) * len) / steps;
        d += ` L${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      return d;
    });
  }, [x, y, boardSize, seed]);
  return (
    <Box
      component="svg"
      viewBox={`0 0 ${boardSize} ${boardSize}`}
      sx={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        animation: "cracksFade 1.7s ease forwards",
        "@keyframes cracksFade": {
          "0%, 70%": { opacity: 1 },
          "100%": { opacity: 0 },
        },
      }}
    >
      {paths.map((d, i) => (
        <g key={i}>
          <path
            d={d}
            fill="none"
            stroke="rgba(0,0,0,0.55)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            style={{
              strokeDasharray: 1,
              strokeDashoffset: 1,
              animation: `crackDraw 0.35s ease-out ${i * 0.03}s forwards`,
            }}
          />
          <path
            d={d}
            fill="none"
            stroke="#ffd7d2"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            style={{
              strokeDasharray: 1,
              strokeDashoffset: 1,
              animation: `crackDraw 0.35s ease-out ${i * 0.03}s forwards`,
            }}
          />
        </g>
      ))}
      <style>{"@keyframes crackDraw { to { stroke-dashoffset: 0; } }"}</style>
    </Box>
  );
};

/** Stempel mit Aufprall */
const Stamp = ({ text, color }: { text: string; color: string }) => (
  <Box
    sx={{
      position: "absolute",
      inset: 0,
      display: "grid",
      placeItems: "center",
      pointerEvents: "none",
    }}
  >
    <Box
      sx={{
        px: 2,
        py: 0.5,
        border: `4px solid ${color}`,
        borderRadius: "10px",
        color,
        fontSize: "clamp(28px, 10vw, 46px)",
        fontWeight: 900,
        letterSpacing: 2,
        textTransform: "uppercase",
        backgroundColor: "rgba(20,10,10,0.55)",
        textShadow: `0 0 12px ${color}`,
        boxShadow: `0 0 24px ${color}`,
        opacity: 0,
        animation: "stamp 1.7s cubic-bezier(.2,1.2,.4,1) forwards",
        "@keyframes stamp": {
          "0%": { opacity: 0, transform: "scale(3) rotate(-14deg)" },
          "14%": { opacity: 1, transform: "scale(0.92) rotate(-8deg)" },
          "22%": { transform: "scale(1) rotate(-8deg)" },
          "78%": { opacity: 1, transform: "scale(1) rotate(-8deg)" },
          "100%": { opacity: 0, transform: "scale(1.05) rotate(-8deg)" },
        },
      }}
    >
      {text}
    </Box>
  </Box>
);

/** Rauchwolke am Feld */
const Smoke = ({
  x,
  y,
  size,
  seed,
}: {
  x: number;
  y: number;
  size: number;
  seed: number;
}) => {
  const puffs = useMemo(() => {
    const r = rand(seed * 3 + 23);
    return Array.from({ length: 7 }, () => ({
      dx: (r() - 0.5) * size * 1.6,
      dy: -size * (0.4 + r() * 1.1),
      s: size * (0.6 + r() * 0.7),
      delay: r() * 0.2,
    }));
  }, [size, seed]);
  return (
    <>
      {puffs.map((p, i) => (
        <Box
          key={i}
          sx={{
            position: "absolute",
            left: x,
            top: y,
            width: p.s,
            height: p.s,
            ml: `${-p.s / 2}px`,
            mt: `${-p.s / 2}px`,
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(90,90,90,0.85), rgba(60,60,60,0) 70%)",
            filter: "blur(2px)",
            opacity: 0,
            "--dx": `${p.dx}px`,
            "--dy": `${p.dy}px`,
            animation: `smoke 1.4s ease-out ${p.delay}s forwards`,
            "@keyframes smoke": {
              "0%": { opacity: 0.9, transform: "translate(0,0) scale(0.3)" },
              "100%": {
                opacity: 0,
                transform: "translate(var(--dx), var(--dy)) scale(1.8)",
              },
            },
          }}
        />
      ))}
    </>
  );
};

/** Fallende Symbole von oben */
const Rain = ({
  boardSize,
  seed,
  glyph,
  color,
  count = 16,
}: {
  boardSize: number;
  seed: number;
  glyph: string;
  color: string;
  count?: number;
}) => {
  const drops = useMemo(() => {
    const r = rand(seed * 41 + 2);
    return Array.from({ length: count }, () => ({
      left: r() * boardSize,
      size: 14 + r() * 18,
      delay: r() * 0.7,
      dur: 0.8 + r() * 0.5,
      rot: (r() - 0.5) * 80,
    }));
  }, [boardSize, seed, count]);
  return (
    <>
      {drops.map((d, i) => (
        <Box
          key={i}
          sx={{
            position: "absolute",
            left: d.left,
            top: -40,
            fontSize: d.size,
            fontWeight: 900,
            color,
            textShadow: "0 2px 4px rgba(0,0,0,0.6)",
            opacity: 0,
            "--fallTo": `${boardSize + 60}px`,
            "--rot": `${d.rot}deg`,
            animation: `rain ${d.dur}s cubic-bezier(.5,0,.9,.6) ${d.delay}s forwards`,
            "@keyframes rain": {
              "0%": { opacity: 1, transform: "translateY(0) rotate(0)" },
              "100%": {
                opacity: 0.8,
                transform: "translateY(var(--fallTo)) rotate(var(--rot))",
              },
            },
          }}
        >
          {glyph}
        </Box>
      ))}
    </>
  );
};

/** Pulsierender Alarmrand */
const Siren = ({ color }: { color: string }) => (
  <Box
    sx={{
      position: "absolute",
      inset: 0,
      borderRadius: "6px",
      pointerEvents: "none",
      boxShadow: `inset 0 0 0 4px ${color}, inset 0 0 40px ${color}`,
      opacity: 0,
      animation: "siren 0.45s ease-in-out 3",
      "@keyframes siren": {
        "0%, 100%": { opacity: 0 },
        "50%": { opacity: 1 },
      },
    }}
  />
);

/**
 * Springer springt vom Start- aufs Zielfeld und schlägt dabei einen Salto,
 * mit Lichtspur entlang der Flugbahn.
 */
const KnightFlip = ({
  x,
  y,
  fromX,
  fromY,
  squareSize,
  color,
}: {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  squareSize: number;
  color: string;
}) => {
  const dx = fromX - x;
  const dy = fromY - y;
  // höchster Punkt: gut ein Feld über dem höheren der beiden Felder, aber im Brett
  const peak = Math.max(
    Math.min(0, dy) - squareSize * 1.2,
    squareSize * 0.55 - y
  );
  // Kontrollpunkt der Bogenbahn (quadratische Bézierkurve, Scheitel bei t = 0,5)
  const cx = dx / 2;
  const cy = 2 * (peak - dy / 4);
  const at = (t: number) => ({
    px: (1 - t) * (1 - t) * dx + 2 * (1 - t) * t * cx,
    py: (1 - t) * (1 - t) * dy + 2 * (1 - t) * t * cy,
  });
  // Salto in Flugrichtung
  const spin = dx > 0 ? -360 : 360;
  const keyframes: Record<string, object> = {};
  const steps = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1];
  steps.forEach((t) => {
    const { px, py } = at(t);
    keyframes[`${Math.round(t * 62)}%`] = {
      opacity: 1,
      transform: `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) rotate(${spin * t}deg) scale(${1 + 0.45 * Math.sin(Math.PI * t)})`,
    };
  });
  keyframes["68%"] = {
    opacity: 1,
    transform: `translate(-50%,-42%) rotate(${spin}deg) scale(1.2, 0.82)`,
  };
  keyframes["76%"] = {
    opacity: 1,
    transform: `translate(-50%,-53%) rotate(${spin}deg) scale(0.96, 1.06)`,
  };
  keyframes["84%"] = {
    opacity: 1,
    transform: `translate(-50%,-50%) rotate(${spin}deg) scale(1)`,
  };
  keyframes["100%"] = {
    opacity: 0,
    transform: `translate(-50%,-50%) rotate(${spin}deg) scale(1.5)`,
  };
  const trail = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
  return (
    <>
      {trail.map((t, i) => {
        const { px, py } = at(t);
        return (
          <Box
            key={i}
            sx={{
              position: "absolute",
              left: x + px,
              top: y + py,
              width: squareSize * 0.2,
              height: squareSize * 0.2,
              borderRadius: "50%",
              background: color,
              boxShadow: `0 0 12px ${color}`,
              opacity: 0,
              transform: "translate(-50%,-50%)",
              animation: `trailDot .6s ease-out ${t * 0.62 * 1.2}s forwards`,
              "@keyframes trailDot": {
                "0%": {
                  opacity: 0.95,
                  transform: "translate(-50%,-50%) scale(1)",
                },
                "100%": {
                  opacity: 0,
                  transform: "translate(-50%,-50%) scale(0.2)",
                },
              },
            }}
          />
        );
      })}
      <Box
        sx={{
          position: "absolute",
          left: x,
          top: y,
          fontSize: squareSize * 0.95,
          lineHeight: 1,
          color: "#ffffff",
          textShadow: `0 0 16px ${color}, 0 0 4px ${color}`,
          opacity: 0,
          pointerEvents: "none",
          animation: "knightFlip 1.2s cubic-bezier(.35,.1,.45,1) forwards",
          "@keyframes knightFlip": keyframes,
        }}
      >
        ♞
      </Box>
    </>
  );
};

/** Kinder erst nach `ms` einblenden (damit ihre Animationen beim Aufprall starten) */
const Delayed = ({ ms, children }: { ms: number; children: ReactNode }) => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return show ? <>{children}</> : null;
};

/**
 * Figur fliegt vom Startfeld im Bogen aufs Zielfeld und kracht dort auf
 * (Turm). Mit `dive` stürzt sie stattdessen in gerader Linie aus der
 * Zugrichtung herein (Läufer).
 */
const Slam = ({
  x,
  y,
  fromX,
  fromY,
  squareSize,
  glyph,
  dive,
}: {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  squareSize: number;
  glyph: string;
  dive?: boolean;
}) => {
  let dx = fromX - x;
  let dy = fromY - y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dive) {
    // aus der Zugrichtung, mindestens drei Felder weit weg
    const k = Math.max(dist, squareSize * 3.2) / dist;
    dx *= k;
    dy *= k;
  }
  // Scheitel des Bogens: über beiden Feldern, aber innerhalb des Bretts
  const midY = Math.max(
    Math.min(0, dy) - squareSize * 1.3,
    squareSize * 0.55 - y
  );
  const tilt = dive ? (dx < 0 ? -35 : 35) : dx < 0 ? -12 : dx > 0 ? 12 : 0;
  return (
    <Box
      sx={{
        position: "absolute",
        left: x,
        top: y,
        fontSize: squareSize * 1.15,
        lineHeight: 1,
        color: "#ffffff",
        textShadow: "0 0 14px rgba(38,224,216,0.9), 0 6px 6px rgba(0,0,0,0.6)",
        opacity: 0,
        pointerEvents: "none",
        animation: `slam${dive ? "Dive" : "Arc"} ${dive ? 1.3 : 1.7}s linear forwards`,
        [`@keyframes slam${dive ? "Dive" : "Arc"}`]: {
          "0%": {
            opacity: dive ? 1 : 0.9,
            transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${dive ? 1.8 : 1}) rotate(${tilt}deg)`,
            animationTimingFunction: dive
              ? "cubic-bezier(.55,0,1,.45)"
              : "cubic-bezier(.2,.6,.5,1)",
          },
          ...(dive
            ? {}
            : {
                "23%": {
                  opacity: 1,
                  transform: `translate(calc(-50% + ${dx * 0.45}px), calc(-50% + ${midY}px)) scale(1.6) rotate(${tilt * 0.5}deg)`,
                  animationTimingFunction: "cubic-bezier(.6,0,1,.6)",
                },
              }),
          // Aufprall (Turm: nach 680 ms, Läufer: nach 440 ms)
          [dive ? "34%" : "40%"]: {
            opacity: 1,
            transform: "translate(-50%,-50%) scale(1.25, 0.8)",
          },
          [dive ? "42%" : "46%"]: {
            transform: "translate(-50%,-56%) scale(0.95, 1.08)",
          },
          [dive ? "50%" : "52%"]: {
            transform: "translate(-50%,-50%) scale(1)",
          },
          "84%": { opacity: 1, transform: "translate(-50%,-50%) scale(1)" },
          "100%": { opacity: 0, transform: "translate(-50%,-50%) scale(1.25)" },
        },
      }}
    >
      {glyph}
    </Box>
  );
};

export interface MoveEffectProps {
  classification?: C;
  isMate?: boolean;
  /** Matt durch den Nutzer (Konfetti) oder gegen ihn (gedämpft) */
  mateByUser?: boolean;
  /** Welche Variante der Brillant-/Patzer-Animation */
  variant?: number;
  /** Pixel-Mittelpunkt des Zielfeldes */
  x: number;
  y: number;
  /** Pixel-Mittelpunkt des Startfeldes (für Flug-Animationen) */
  fromX?: number;
  fromY?: number;
  squareSize: number;
  boardSize: number;
  effectKey: number;
  reducedMotion: boolean;
}

export const EFFECT_VARIANTS = { brilliant: 4, blunder: 4 } as const;

/** Figurenspezifische Brillant-Animationen (zusätzlich zu den 4 allgemeinen) */
export const BRILLIANT_SPECIAL = { rook: 4, knight: 5, bishop: 6 } as const;

/**
 * Passende Spezial-Animation für einen brillanten Zug, sonst null (→ allgemein).
 * Turm und Läufer nur, wenn genau diese Figur geopfert wird; der Springer immer.
 */
export const specialBrilliantVariant = (m: {
  piece: string;
  to: string;
  sacrifice?: { movedPiece: boolean; pieces: { square: string }[] };
}): number | null => {
  if (m.piece === "n") return BRILLIANT_SPECIAL.knight;
  const sacrificed =
    !!m.sacrifice?.movedPiece &&
    m.sacrifice.pieces.some((p) => p.square === m.to);
  if (!sacrificed) return null;
  if (m.piece === "r") return BRILLIANT_SPECIAL.rook;
  if (m.piece === "b") return BRILLIANT_SPECIAL.bishop;
  return null;
};

export const nextEffectVariant = (kind: keyof typeof EFFECT_VARIANTS): number =>
  nextEffectVariantOf(kind, EFFECT_VARIANTS[kind]);

function nextEffectVariantOf(kind: string, count: number): number {
  const key = `fxVariant:${kind}`;
  let n = 0;
  try {
    n = (Number(localStorage.getItem(key)) || 0) + 1;
    localStorage.setItem(key, String(n));
  } catch {
    n = Math.floor(Math.random() * 100);
  }
  return n % count;
}

/** Nur für Tests/Vorschau: feste Brillant-Variante (localStorage „fxForceBrilliant“). */
const forcedBrilliantVariant = (): number | null => {
  try {
    const v = localStorage.getItem("fxForceBrilliant");
    return v === null ? null : Number(v);
  } catch {
    return null;
  }
};

/** Animations-Variante für einen Zug (Review und Analysebrett) */
export const pickEffectVariant = (
  classification: C | undefined,
  move: Parameters<typeof specialBrilliantVariant>[0]
): number =>
  classification === C.Brilliant
    ? (forcedBrilliantVariant() ??
      specialBrilliantVariant(move) ??
      nextEffectVariant("brilliant"))
    : classification === C.Blunder
      ? nextEffectVariant("blunder")
      : 0;

const TEAL_GRADIENT = `linear-gradient(100deg,${TEAL} 20%,#e9fffe 42%,#26e0d8 60%,${TEAL} 80%)`;
const TEAL_GLOW = "rgba(38,224,216,0.9)";
const TEAL_COLORS = [TEAL, "#26e0d8", "#bffaf6", "#ffffff"];
const RED = "#fa412d";

function BrilliantEffect({
  variant,
  x,
  y,
  fromX,
  fromY,
  squareSize,
  boardSize,
  effectKey,
  reducedMotion,
}: Required<
  Omit<MoveEffectProps, "classification" | "isMate" | "mateByUser">
>) {
  if (reducedMotion) {
    return (
      <>
        <Flash color="rgba(38,224,216,0.4)" />
        <Banner
          text={tx("Brillant!!", "Brilliant!!")}
          gradient={TEAL_GRADIENT}
          glow={TEAL_GLOW}
        />
      </>
    );
  }
  switch (variant) {
    // Turmopfer: der Turm fliegt vom Startfeld im Bogen aufs Zielfeld und kracht auf
    case BRILLIANT_SPECIAL.rook:
      return (
        <>
          <Clip>
            <Slam
              x={x}
              y={y}
              fromX={fromX}
              fromY={fromY}
              squareSize={squareSize}
              glyph="♜"
            />
          </Clip>
          <Delayed ms={680}>
            <Flash color="rgba(38,224,216,0.35)" />
            <Shockwave x={x} y={y} color="#ffffff" size={squareSize * 1.2} />
            <Shockwave
              x={x}
              y={y}
              color="#26e0d8"
              size={squareSize}
              delay={0.1}
            />
            <Sparkles boardSize={boardSize} seed={effectKey} color="#7ff5ee" />
            <Banner
              text={tx("Brillant!!", "Brilliant!!")}
              gradient={TEAL_GRADIENT}
              glow={TEAL_GLOW}
            />
          </Delayed>
        </>
      );
    // Springer: Salto vom Start- aufs Zielfeld mit Lichtspur, Landung mit Welle
    case BRILLIANT_SPECIAL.knight:
      return (
        <>
          <Clip>
            <KnightFlip
              x={x}
              y={y}
              fromX={fromX}
              fromY={fromY}
              squareSize={squareSize}
              color="#26e0d8"
            />
          </Clip>
          <Shockwave
            x={x}
            y={y}
            color="#26e0d8"
            size={squareSize}
            delay={0.8}
          />
          <Shockwave
            x={x}
            y={y}
            color="#ffffff"
            size={squareSize * 0.7}
            delay={0.9}
          />
          <Sparkles boardSize={boardSize} seed={effectKey} color="#7ff5ee" />
          <Banner
            text={tx("Brillant!!", "Brilliant!!")}
            gradient={TEAL_GRADIENT}
            glow={TEAL_GLOW}
            style="slide"
          />
        </>
      );
    // Läuferopfer: der Läufer stürzt aus der Zugrichtung herein, Splitter, „BRILLIANT!!“
    case BRILLIANT_SPECIAL.bishop:
      return (
        <>
          <Clip>
            <Slam
              x={x}
              y={y}
              fromX={fromX}
              fromY={fromY}
              squareSize={squareSize}
              glyph="♝"
              dive
            />
          </Clip>
          <Delayed ms={440}>
            <Flash color="rgba(38,224,216,0.45)" />
            <Shards
              x={x}
              y={y}
              spread={squareSize * 3.4}
              seed={effectKey}
              colors={TEAL_COLORS}
            />
            <Shockwave x={x} y={y} color="#ffffff" size={squareSize * 1.1} />
            <Banner
              text="Brilliant!!"
              gradient={TEAL_GRADIENT}
              glow={TEAL_GLOW}
              style="letters"
            />
          </Delayed>
        </>
      );
    // Supernova: Lichtstrahlen + Funkeln, Banner fliegt seitlich rein
    case 1:
      return (
        <>
          <Flash color="rgba(38,224,216,0.5)" />
          <Rays
            x={x}
            y={y}
            size={boardSize * 1.5}
            color="rgba(127,245,238,0.75)"
          />
          <Shockwave x={x} y={y} color="#ffffff" size={squareSize * 0.7} />
          <Sparkles boardSize={boardSize} seed={effectKey} color="#26e0d8" />
          <Banner
            text={tx("Brillant!!", "Brilliant!!")}
            gradient={TEAL_GRADIENT}
            glow={TEAL_GLOW}
            style="slide"
          />
        </>
      );
    // Kristall: Splitter schießen weg, „!!“ bläht sich auf, Banner fällt von oben
    case 2:
      return (
        <>
          <Flash color="rgba(38,224,216,0.35)" />
          <Ghost
            x={x}
            y={y}
            text="!!"
            color="#7ff5ee"
            size={squareSize * 0.7}
          />
          <Shards
            x={x}
            y={y}
            spread={squareSize * 3.6}
            seed={effectKey}
            colors={TEAL_COLORS}
          />
          <Shockwave
            x={x}
            y={y}
            color="#26e0d8"
            size={squareSize}
            delay={0.05}
          />
          <Banner
            text={tx("Brillant!!", "Brilliant!!")}
            gradient={TEAL_GRADIENT}
            glow={TEAL_GLOW}
            style="drop"
          />
        </>
      );
    // Polarlicht: Lichtband übers Brett, Wellen, aufsteigende Funken, Buchstaben einzeln
    case 3:
      return (
        <>
          <Clip>
            <Sweep color="rgba(38,224,216,0.55)" />
            <Embers
              boardSize={boardSize}
              seed={effectKey}
              colors={TEAL_COLORS}
            />
          </Clip>
          {[0, 0.15, 0.3].map((d) => (
            <Shockwave
              key={d}
              x={x}
              y={y}
              color="#26e0d8"
              size={squareSize * 0.8}
              delay={d}
            />
          ))}
          <Banner
            text={tx("Brillant!!", "Brilliant!!")}
            gradient={TEAL_GRADIENT}
            glow={TEAL_GLOW}
            style="letters"
          />
        </>
      );
    // Explosion: Partikel, doppelte Schockwelle, Banner springt auf
    default:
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
          <Burst
            x={x}
            y={y}
            count={34}
            spread={squareSize * 3.4}
            seed={effectKey}
            colors={TEAL_COLORS}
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
          <Banner
            text={tx("Brillant!!", "Brilliant!!")}
            gradient={TEAL_GRADIENT}
            glow={TEAL_GLOW}
          />
        </>
      );
  }
}

function BlunderEffect({
  variant,
  x,
  y,
  squareSize,
  boardSize,
  effectKey,
  reducedMotion,
}: Required<
  Omit<MoveEffectProps, "classification" | "isMate" | "mateByUser">
>) {
  if (reducedMotion) return <Flash color="rgba(250,65,45,0.5)" vignette />;
  switch (variant) {
    // Riss: das Brett bekommt Sprünge
    case 1:
      return (
        <>
          <Flash color="rgba(255,255,255,0.35)" />
          <Clip>
            <Cracks x={x} y={y} boardSize={boardSize} seed={effectKey} />
          </Clip>
          <Flash color="rgba(250,65,45,0.45)" vignette />
          <Ghost x={x} y={y} text="??" color={RED} size={squareSize * 0.6} />
        </>
      );
    // Absturz: „??“ regnet herunter, das Brett sackt kurz weg (siehe boardSx)
    case 2:
      return (
        <>
          <Flash color="rgba(40,0,0,0.6)" vignette />
          <Clip>
            <Rain
              boardSize={boardSize}
              seed={effectKey}
              glyph="??"
              color={RED}
            />
          </Clip>
          <Smoke x={x} y={y} size={squareSize} seed={effectKey} />
        </>
      );
    // Alarm: pulsierender roter Rand und Stempel
    case 3:
      return (
        <>
          <Siren color="rgba(250,65,45,0.85)" />
          <Smoke x={x} y={y} size={squareSize * 0.9} seed={effectKey} />
          <Stamp text={tx("Patzer??", "Blunder??")} color="#ff5a45" />
        </>
      );
    // Erdbeben: Wackeln, roter Rand, „?“-Splitter
    default:
      return (
        <>
          <Flash color="rgba(250,65,45,0.55)" vignette />
          <Burst
            x={x}
            y={y}
            count={10}
            spread={squareSize * 1.2}
            seed={effectKey}
            colors={[RED, "#ff8a7a"]}
            glyphs={["?"]}
          />
        </>
      );
  }
}

/** Effekt-Ebene für den gerade gezeigten Zug. Wird per `key` neu gestartet. */
export function MoveEffect({
  classification,
  isMate,
  mateByUser = true,
  variant = 0,
  x,
  y,
  fromX,
  fromY,
  squareSize,
  boardSize,
  effectKey,
  reducedMotion,
}: MoveEffectProps) {
  if (!classification && !isMate) return null;
  const common = {
    variant,
    x,
    y,
    fromX: fromX ?? x,
    fromY: fromY ?? y,
    squareSize,
    boardSize,
    effectKey,
    reducedMotion,
  };

  if (isMate && !mateByUser) {
    return (
      <>
        <Flash color="rgba(20,20,20,0.75)" vignette />
        <Banner
          text={tx("Schachmatt", "Checkmate")}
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
          text={tx("Schachmatt!", "Checkmate!")}
          gradient="linear-gradient(100deg,#ffe08a 20%,#fff 40%,#ffb938 60%)"
          glow="rgba(255,200,60,0.8)"
        />
      </>
    );
  }

  switch (classification) {
    case C.Brilliant:
      return <BrilliantEffect {...common} />;
    case C.Best:
      return <Shockwave x={x} y={y} color="#81b64c" size={squareSize * 0.9} />;
    case C.Blunder:
      return <BlunderEffect {...common} />;
    case C.Mistake:
      return <Flash color="rgba(255,164,89,0.4)" vignette />;
    case C.Miss:
      return <Flash color="rgba(255,119,105,0.4)" vignette />;
    default:
      return null;
  }
}

/** Bewegung des ganzen Bretts (Patzer/Verpasst), je nach Variante. */
export const shakeSx = (
  classification?: C,
  reducedMotion?: boolean,
  variant = 0
) => {
  if (reducedMotion) return {};
  if (
    classification === C.Miss ||
    (classification === C.Blunder && variant === 0)
  ) {
    return {
      animation: `boardShake ${classification === C.Blunder ? 0.5 : 0.35}s cubic-bezier(.36,.07,.19,.97) both`,
      "@keyframes boardShake": {
        "10%, 90%": { transform: "translateX(-2px)" },
        "20%, 80%": { transform: "translateX(4px)" },
        "30%, 50%, 70%": { transform: "translateX(-7px)" },
        "40%, 60%": { transform: "translateX(7px)" },
      },
    };
  }
  if (classification !== C.Blunder) return {};
  if (variant === 1)
    return {
      animation: "boardJolt 0.35s ease-out both",
      "@keyframes boardJolt": {
        "0%": { transform: "translate(0,0) rotate(0)" },
        "25%": { transform: "translate(-3px,3px) rotate(-1.2deg)" },
        "55%": { transform: "translate(2px,-1px) rotate(0.6deg)" },
        "100%": { transform: "translate(0,0) rotate(0)" },
      },
    };
  if (variant === 2)
    return {
      animation: "boardSag 0.9s cubic-bezier(.3,1.4,.5,1) both",
      "@keyframes boardSag": {
        "0%": { transform: "translateY(0) rotate(0)", filter: "grayscale(0)" },
        "30%": {
          transform: "translateY(12px) rotate(-2.5deg)",
          filter: "grayscale(0.85)",
        },
        "100%": {
          transform: "translateY(0) rotate(0)",
          filter: "grayscale(0)",
        },
      },
    };
  return {
    animation: "boardThud 0.6s ease-out both",
    "@keyframes boardThud": {
      "0%": { transform: "scale(1)" },
      "15%": { transform: "scale(0.95)" },
      "35%": { transform: "scale(1.015)" },
      "100%": { transform: "scale(1)" },
    },
  };
};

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

const BRILLIANT_SOUNDS: (() => void)[] = [
  () => {
    [784, 988, 1175, 1568, 1976].forEach((f, i) =>
      tone(f, i * 0.065, 0.5, "sine", 0.11)
    );
    tone(2637, 0.33, 0.6, "sine", 0.05);
  },
  () => {
    tone(392, 0, 0.5, "sine", 0.06, 1568);
    [1047, 1319, 1568].forEach((f) => tone(f, 0.22, 0.9, "sine", 0.06));
    tone(3136, 0.3, 0.4, "sine", 0.03);
  },
  () => {
    [2093, 1568, 2637, 2093, 3136].forEach((f, i) =>
      tone(f, i * 0.08, 0.25, "triangle", 0.06)
    );
  },
  () => {
    [523, 659, 784, 988, 1175, 1319, 1568].forEach((f, i) =>
      tone(f, i * 0.05, 0.35, "sine", 0.07)
    );
  },
];

const BLUNDER_SOUNDS: (() => void)[] = [
  () => {
    tone(220, 0, 0.45, "sawtooth", 0.06, 90);
    tone(110, 0.02, 0.5, "sine", 0.12, 60);
  },
  () => {
    tone(1400, 0, 0.12, "sawtooth", 0.05, 200);
    tone(160, 0.05, 0.4, "sine", 0.12, 70);
  },
  () => {
    tone(600, 0, 0.7, "triangle", 0.08, 70);
  },
  () => {
    [740, 560, 740, 560].forEach((f, i) =>
      tone(f, i * 0.16, 0.14, "square", 0.035)
    );
  },
];

/** Im Tipp-Ereignis aufrufen: iOS gibt Ton erst nach einer Berührung frei */
export const unlockEffectAudio = () => {
  try {
    audio();
  } catch {
    /* Audio nicht verfügbar */
  }
};

/** Ton-Schalter der Review (gilt auch fürs Analysebrett) */
export const SOUND_KEY = "reviewSound";

export const playClassificationSound = (
  classification?: C,
  isMate?: boolean,
  variant = 0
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
        // Spezial-Animationen (Turm, Springer, Läufer) nutzen die normalen Klänge
        BRILLIANT_SOUNDS[variant % BRILLIANT_SOUNDS.length]();
        break;
      case C.Blunder:
        BLUNDER_SOUNDS[variant % BLUNDER_SOUNDS.length]();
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
  else if (classification === C.Blunder) navigator.vibrate(90);
};
