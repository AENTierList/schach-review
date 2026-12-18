// Ausgewählte Kurse (englisch) in fester Reihenfolge, plus Schlüssel je Text.
import { createHash } from "node:crypto";
import { loadOpenRep, loadOpeningGym } from "./sources.mjs";
import { OPENREP, OPENING_GYM } from "./selection.mjs";

export const keyOf = (s) =>
  createHash("sha1").update(s).digest("hex").slice(0, 10);

export const selectedCourses = () => {
  const or = loadOpenRep();
  const og = loadOpeningGym();
  const a = OPENREP.map((slug) => {
    const c = or.find((x) => x.slug === slug);
    if (!c) throw new Error(`OpenRep-Kurs fehlt: ${slug}`);
    return c;
  });
  const b = OPENING_GYM.map((s) => {
    const c = og.find((x) => x.slug === s.id);
    if (!c) throw new Error(`Opening-Gym-Kurs fehlt: ${s.id}`);
    const names = (list) => {
      const miss = list.filter((k) => !c.lessons.some((l) => l.title === k));
      if (miss.length) throw new Error(`Lektion fehlt in ${s.id}: ${miss}`);
    };
    let lessons = c.lessons;
    if (s.keep)
      names(s.keep),
        (lessons = lessons.filter((l) => s.keep.includes(l.title)));
    if (s.drop)
      names(s.drop),
        (lessons = lessons.filter((l) => !s.drop.includes(l.title)));
    return { ...c, lessons };
  });
  return [...a, ...b];
};

/** Alle zu übersetzenden Texte in Lesereihenfolge */
export const allStrings = (courses) => {
  const out = new Map();
  const add = (s) => s && !out.has(keyOf(s)) && out.set(keyOf(s), s);
  for (const c of courses) {
    [c.title, c.summary, c.description, ...(c.ideas ?? [])].forEach(add);
    for (const l of c.lessons) {
      [l.chapter, l.title, l.goal, l.intro].forEach(add);
      l.moves.forEach((m) => add(m.comment));
    }
  }
  return out;
};
