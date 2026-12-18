import { useSetAtom } from "jotai";
import { boardOrientationAtom } from "../states";
import { useEffect } from "react";
import { ToolbarButton } from "@/components/ToolbarButton";
import { tx } from "@/lib/i18n";

export default function FlipBoardButton() {
  const setBoardOrientation = useSetAtom(boardOrientationAtom);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "f") {
        setBoardOrientation((prev) => !prev);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [setBoardOrientation]);

  return (
    <ToolbarButton
      tooltip={tx("Brett drehen", "Flip board")}
      onClick={() => setBoardOrientation((prev) => !prev)}
      icon="eva:flip-fill"
    />
  );
}
