import { tx } from "@/lib/i18n";
import { EngineWorker } from "@/types/engine";
import { isIosDevice, isMobileDevice } from "./shared";

export const getEngineWorker = (enginePath: string): EngineWorker => {
  console.log(`Creating worker from ${enginePath}`);

  const worker = new window.Worker(enginePath);

  // laufende Suchen: jedes „go“ endet mit genau einem „bestmove“
  let searches = 0;
  let idleCallbacks: (() => void)[] = [];

  const engineWorker: EngineWorker = {
    isReady: false,
    uci: (command: string) => {
      if (command.startsWith("go")) searches++;
      worker.postMessage(command);
    },
    whenIdle: () =>
      searches === 0
        ? Promise.resolve()
        : new Promise((resolve) => idleCallbacks.push(resolve)),
    listen: () => null,
    terminate: () => worker.terminate(),
  };

  // Absturz beim Laden (z. B. zu wenig Speicher) an wartende Befehle melden
  worker.onerror = (event) => {
    event.preventDefault?.();
    engineWorker.failed = true;
    engineWorker.onFail?.(
      new Error(event.message || tx("Engine abgestürzt", "Engine crashed"))
    );
  };

  worker.onmessage = (event) => {
    engineWorker.listen(event.data);
    if (!String(event.data).startsWith("bestmove")) return;
    searches = Math.max(0, searches - 1);
    if (searches > 0) return;
    idleCallbacks.forEach((resolve) => resolve());
    idleCallbacks = [];
  };

  return engineWorker;
};

export const sendCommandsToWorker = (
  worker: EngineWorker,
  commands: string[],
  finalMessage: string,
  onNewMessage?: (messages: string[]) => void
): Promise<string[]> => {
  return new Promise((resolve) => {
    const messages: string[] = [];

    worker.listen = (data) => {
      messages.push(data);
      onNewMessage?.(messages);

      if (data.startsWith(finalMessage)) {
        worker.listen = () => null;
        resolve(messages);
      }
    };

    for (const command of commands) {
      worker.uci(command);
    }
  });
};

export const getRecommendedWorkersNb = (): number => {
  const maxWorkersNbFromThreads = Math.max(
    1,
    Math.round(navigator.hardwareConcurrency - 4),
    Math.floor((navigator.hardwareConcurrency * 2) / 3)
  );

  const maxWorkersNbFromMemory =
    "deviceMemory" in navigator && typeof navigator.deviceMemory === "number"
      ? Math.max(1, Math.round(navigator.deviceMemory))
      : 4;

  const maxWorkersNbFromDevice = isIosDevice() ? 2 : isMobileDevice() ? 4 : 8;

  return Math.min(
    maxWorkersNbFromThreads,
    maxWorkersNbFromMemory,
    maxWorkersNbFromDevice
  );
};
