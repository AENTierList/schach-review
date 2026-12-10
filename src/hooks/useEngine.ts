import { isWasmSupported } from "@/lib/engine/shared";
import { Stockfish19 } from "@/lib/engine/stockfish19";
import { UciEngine } from "@/lib/engine/uciEngine";
import { EngineName } from "@/types/enums";
import { useEffect, useState } from "react";

export const useEngine = (engineName: EngineName | undefined) => {
  const [engine, setEngine] = useState<UciEngine | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (!engineName) return;

    if (!isWasmSupported()) {
      return;
    }

    pickEngine(engineName).then((newEngine) => {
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

  return engine;
};

const pickEngine = (engine: EngineName): Promise<UciEngine> => {
  switch (engine) {
    case EngineName.Stockfish19Lite:
      return Stockfish19.create(true);
    case EngineName.Stockfish19:
    default:
      return Stockfish19.create(false);
  }
};
