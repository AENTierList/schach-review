/** Glicko-2 für eine einzelne Aufgabe: gelöst = Sieg gegen das Puzzle. */
export interface Glicko {
  r: number;
  d: number;
  v: number;
}

export const DEFAULT_GLICKO: Glicko = { r: 1500, d: 500, v: 0.09 };
const TAU = 0.75;
const SCALE = 173.7178;
const MIN_D = 45;
const MAX_D = 500;
const MAX_V = 0.1;
/** Unsicherheit der (viel gespielten) Puzzles */
export const PUZZLE_DEVIATION = 75;

export const rate = (
  p: Glicko,
  oppRating: number,
  win: boolean,
  oppDeviation = PUZZLE_DEVIATION
): Glicko => {
  const phi = p.d / SCALE;
  const phiO = oppDeviation / SCALE;
  const g = 1 / Math.sqrt(1 + (3 * phiO * phiO) / (Math.PI * Math.PI));
  const e = 1 / (1 + Math.exp((-g * (p.r - oppRating)) / SCALE));
  const v = 1 / (g * g * e * (1 - e));
  const diff = g * ((win ? 1 : 0) - e);
  const delta = v * diff;

  // Neue Volatilität (Illinois-Verfahren aus dem Glicko-2-Papier)
  const a = Math.log(p.v * p.v);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const t = phi * phi + v + ex;
    return (ex * (delta * delta - t)) / (2 * t * t) - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v)
    B = Math.log(delta * delta - phi * phi - v);
  else {
    let k = 1;
    while (f(a - k * TAU) < 0 && k < 100) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else fA /= 2;
    B = C;
    fB = fC;
  }
  const vol = Math.min(MAX_V, Math.exp(A / 2));
  const phiStar2 = phi * phi + vol * vol;
  const phiNew = 1 / Math.sqrt(1 / phiStar2 + 1 / v);
  return {
    r: Math.max(400, Math.min(4000, p.r + SCALE * phiNew * phiNew * diff)),
    d: Math.max(MIN_D, Math.min(MAX_D, phiNew * SCALE)),
    v: vol,
  };
};

/** Mischung aus altem und neuem Wert (Gewicht 0–1) */
export const blend = (a: Glicko, b: Glicko, w: number): Glicko => ({
  r: a.r * (1 - w) + b.r * w,
  d: a.d * (1 - w) + b.d * w,
  v: a.v * (1 - w) + b.v * w,
});
