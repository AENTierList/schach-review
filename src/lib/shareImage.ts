/** Profil-Statistik als teilbares Bild (Story-Format 1080×1920). */
import { PALETTES } from "@/sections/appShell/theme";
import { tx } from "@/lib/i18n";

export interface ShareData {
  name: string;
  subtitle: string;
  ratings: { label: string; value: string; color: string }[];
  avgAccuracy: string;
  bestAccuracy: string;
  games: number;
  brilliants: number;
  greats: number;
  estElo: string;
  strength?: string;
  weakness?: string;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const roundRect = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
};

export const renderShareImage = async (d: ShareData): Promise<Blob> => {
  const P = PALETTES.dark;
  const W = 1080;
  const H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#3a3835");
  grad.addColorStop(1, "#1d1c1a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Schachbrett-Muster dezent im Hintergrund
  ctx.globalAlpha = 0.05;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      if ((x + y) % 2) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(x * 135, 1400 + y * 65, 135, 65);
      }
  ctx.globalAlpha = 1;

  const font = (size: number, weight = 700) =>
    `${weight} ${size}px Roboto, system-ui, sans-serif`;
  const logo = await loadImage("/logo.png");
  if (logo) ctx.drawImage(logo, 90, 110, 120, 120);
  ctx.fillStyle = P.green;
  ctx.font = font(40, 900);
  ctx.fillText("ChessCheck", 236, 160);
  ctx.fillStyle = P.textMuted;
  ctx.font = font(32, 500);
  ctx.fillText(tx("Meine Schach-Statistik", "My chess stats"), 236, 210);

  ctx.fillStyle = "#fff";
  ctx.font = font(96, 900);
  ctx.fillText(d.name.slice(0, 18), 90, 390);
  ctx.fillStyle = P.textMuted;
  ctx.font = font(36, 500);
  ctx.fillText(d.subtitle, 90, 450);

  // Wertungen
  const rw =
    (W - 180 - 30 * (d.ratings.length - 1)) / Math.max(1, d.ratings.length);
  d.ratings.slice(0, 4).forEach((r, i) => {
    const x = 90 + i * (rw + 30);
    roundRect(ctx, x, 520, rw, 190, 28);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fill();
    ctx.fillStyle = r.color;
    ctx.font = font(34, 800);
    ctx.fillText(r.label, x + 28, 580);
    ctx.fillStyle = "#fff";
    ctx.font = font(76, 900);
    ctx.fillText(r.value, x + 28, 670);
  });

  // große Kennzahl
  roundRect(ctx, 90, 760, W - 180, 340, 36);
  ctx.fillStyle = "rgba(85,150,242,0.16)";
  ctx.fill();
  ctx.fillStyle = P.green;
  ctx.font = font(40, 800);
  ctx.fillText(tx("Ø GENAUIGKEIT", "AVG. ACCURACY"), 140, 840);
  ctx.fillStyle = "#fff";
  ctx.font = font(170, 900);
  ctx.fillText(d.avgAccuracy, 130, 1010);
  ctx.fillStyle = P.textMuted;
  ctx.font = font(36, 500);
  ctx.fillText(
    tx(
      `Beste Partie: ${d.bestAccuracy} · Ø Partie-Rating ${d.estElo}`,
      `Best game: ${d.bestAccuracy} · avg. game rating ${d.estElo}`
    ),
    140,
    1070
  );

  // Kacheln
  const tiles: [string, string, string][] = [
    [String(d.games), tx("Analysen", "Analyses"), "#fff"],
    [String(d.brilliants), tx("Brillant", "Brilliant"), "#26c2b9"],
    [String(d.greats), tx("Großartig", "Great"), "#749bbf"],
  ];
  const tw = (W - 180 - 60) / 3;
  tiles.forEach(([v, l, col], i) => {
    const x = 90 + i * (tw + 30);
    roundRect(ctx, x, 1140, tw, 220, 30);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fill();
    ctx.fillStyle = col;
    ctx.font = font(96, 900);
    ctx.fillText(v, x + 30, 1265);
    ctx.fillStyle = P.textMuted;
    ctx.font = font(36, 600);
    ctx.fillText(l, x + 30, 1325);
  });

  ctx.font = font(40, 700);
  let y = 1460;
  if (d.strength) {
    ctx.fillStyle = "#fff";
    ctx.fillText(
      tx(`💪 Stärke: ${d.strength}`, `💪 Strength: ${d.strength}`),
      90,
      y
    );
    y += 70;
  }
  if (d.weakness) {
    ctx.fillStyle = "#fff";
    ctx.fillText(
      tx(`🎯 Daran arbeite ich: ${d.weakness}`, `🎯 Working on: ${d.weakness}`),
      90,
      y
    );
  }

  ctx.fillStyle = P.textMuted;
  ctx.font = font(32, 500);
  ctx.fillText(
    tx(
      "Kostenlose Partieanalyse mit Stockfish 19",
      "Free game analysis with Stockfish 19"
    ),
    90,
    H - 120
  );

  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) =>
        b
          ? resolve(b)
          : reject(new Error(tx("Bild fehlgeschlagen", "Image failed"))),
      "image/png"
    )
  );
};
