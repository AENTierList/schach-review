import { useEngine } from "@/hooks/useEngine";
import { EngineName } from "@/types/enums";
import { useAtomValue } from "jotai";
import { useEffect } from "react";
import { engineNameAtom } from "../states";

/**
 * Engine fürs Analysebrett: Die kleine Engine ist sofort da und rechnet, bis die
 * große (rund 100 MB) geladen ist. Beim Verlassen der Seite werden beide beendet.
 */
export const useAnalysisEngine = () => {
  const name = useAtomValue(engineNameAtom);
  const main = useEngine(name);
  const quick = useEngine(
    name === EngineName.Stockfish19Lite ? undefined : EngineName.Stockfish19Lite
  );

  useEffect(() => () => main?.shutdown(), [main]);
  useEffect(() => () => quick?.shutdown(), [quick]);
  useEffect(() => {
    if (main) quick?.shutdown();
  }, [main, quick]);

  return main ?? quick;
};
