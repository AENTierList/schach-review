import { isWasmSupported } from "@/lib/engine/shared";
import { Stockfish19 } from "@/lib/engine/stockfish19";
import { UciEngine } from "@/lib/engine/uciEngine";
import { EngineName } from "@/types/enums";
import { useEffect, useState } from "react";

/** Engine starten; `failed`: auch die kleine Engine ließ sich nicht starten */
export const useEngineWithStatus = (engineName: EngineName | undefined) => {
  const [engine, setEngine] = useState<UciEngine | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setFailed(false);
    if (!engineName) return;

    if (!isWasmSupported()) {
      return;
    }

    pickEngine(engineName)
      .catch((error) => {
        console.error("Engine konnte nicht gestartet werden", error);
        if (isMounted) setFailed(true);
        return null;
      })
      .then((newEngine) => {
        if (!newEngine) return;
        if (!isMounted) {
          newEngine.shutdown();
          return;
        }

        setEngine((prev) => {
          prev?.shutdown();
          return newEngine;
        });
      });

    return () => {
      isMounted = false;
    };
  }, [engineName]);

  return { engine, failed };
};

export const useEngine = (engineName: EngineName | undefined) =>
  useEngineWithStatus(engineName).engine;

const pickEngine = async (engine: EngineName): Promise<UciEngine> => {
  if (engine === EngineName.Stockfish19Lite) return Stockfish19.create(true);
  try {
    return await Stockfish19.create(false);
  } catch (error) {
    // Große Engine startet nicht (Speicher, Download, Zeitlimit) → kleine nehmen
    console.warn("Stockfish 19 startet nicht, nutze die kleine Engine", error);
    return Stockfish19.create(true);
  }
};
