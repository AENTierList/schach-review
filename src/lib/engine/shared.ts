import { EngineName } from "@/types/enums";
import { Stockfish19 } from "./stockfish19";

export const isWasmSupported = () =>
  typeof WebAssembly === "object" &&
  WebAssembly.validate(
    Uint8Array.of(0x0, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00)
  );

export const isIosDevice = () => /iPhone|iPad|iPod/i.test(navigator.userAgent);

export const isMobileDevice = () =>
  isIosDevice() || /Android|Opera Mini/i.test(navigator.userAgent);

export const isEngineSupported = (name: EngineName): boolean => {
  switch (name) {
    case EngineName.Stockfish19:
    case EngineName.Stockfish19Lite:
      return Stockfish19.isSupported();
    default:
      return false;
  }
};
