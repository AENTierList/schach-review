/** Review als PGN mit Bewertungszeichen und Kommentaren; Teilen/Herunterladen. */
import { CLASSIFICATION_LABELS } from "@/constants";
import { MoveClassification as C } from "@/types/enums";
import { Chess } from "chess.js";
import { ReviewData } from "./types";

const NAG: Partial<Record<C, string>> = {
  [C.Brilliant]: "$3",
  [C.Great]: "$1",
  [C.Inaccuracy]: "$6",
  [C.Mistake]: "$2",
  [C.Miss]: "$2",
  [C.Blunder]: "$4",
};

const clean = (s: string) => s.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();

export const reviewToPgn = (
  review: ReviewData,
  originalPgn: string
): string => {
  const c = new Chess();
  try {
    c.loadPgn(originalPgn);
  } catch {
    /* nur Kopfzeilen fehlen */
  }
  const headers = c.getHeaders();
  const head = Object.entries({
    Event: "?",
    Site: "?",
    ...headers,
    Annotator: "drachiianalysis (Stockfish 19)",
    WhiteAccuracy: review.white.accuracy.toFixed(1),
    BlackAccuracy: review.black.accuracy.toFixed(1),
  })
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `[${k} "${String(v).replace(/"/g, "'")}"]`)
    .join("\n");

  let body = "";
  for (const m of review.moves) {
    if (m.color === "w") body += `${m.moveNumber}. `;
    else if (body === "" || body.endsWith("} ")) body += `${m.moveNumber}... `;
    body += m.san;
    const cls = m.classification;
    if (cls && NAG[cls]) body += ` ${NAG[cls]}`;
    const parts: string[] = [];
    if (cls && cls !== C.Book && cls !== C.Forced)
      parts.push(`${CLASSIFICATION_LABELS[cls]} (${m.evalLabel})`);
    if (cls && NAG[cls] && cls !== C.Brilliant && cls !== C.Great && m.bestSan)
      parts.push(`Besser: ${m.bestSan}`);
    if (cls && (NAG[cls] || cls === C.Best)) parts.push(clean(m.comment.text));
    if (m.timeNote) parts.push(clean(m.timeNote));
    if (m.timeSpent !== undefined && m.clockAfter !== undefined) {
      const s = Math.round(m.clockAfter);
      parts.push(
        `[%clk ${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}]`
      );
    }
    body += parts.length ? ` { ${parts.join(" ")} } ` : " ";
  }
  body += review.result;
  // Zeilen auf ~80 Zeichen umbrechen
  const lines: string[] = [];
  let line = "";
  for (const word of body.split(" ")) {
    if ((line + " " + word).length > 80 && line) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return `${head}\n\n${lines.join("\n")}\n`;
};

/** Datei teilen (Handy) oder herunterladen (Fallback). */
export const shareOrDownload = async (
  blob: Blob,
  filename: string,
  title: string
) => {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return "downloaded";
};

export const safeFilename = (s: string) =>
  s
    .replace(/[^\w\-äöüÄÖÜß ]+/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 60) || "partie";
