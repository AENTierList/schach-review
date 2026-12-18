import { describe, expect, it } from "vitest";
import { Puzzle, rules } from "./cook";
import cases from "./lichessCases.json";

/** Die Testfälle aus lichess-puzzler/tagger/test.py, unverändert übernommen */
type Case = {
  rule: string;
  id: string;
  fen: string;
  line: string;
  expect?: boolean;
};
const ported = (cases as Case[]).filter((c) => c.rule in rules);

describe("Lichess-Tagger-Port", () => {
  it.each(ported.map((c) => [`${c.rule} ${c.id}`, c] as const))(
    "%s",
    (_, c) => {
      const p = new Puzzle(c.fen, c.line.split(" "));
      expect(p.length).toBe(c.line.split(" ").length);
      expect(rules[c.rule as keyof typeof rules](p)).toBe(c.expect);
    }
  );
});
