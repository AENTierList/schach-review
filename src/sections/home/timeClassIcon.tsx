import { Icon } from "@iconify/react";

/** Eigene Symbole (Bilder als Maske, damit die Farbe frei wählbar bleibt). */
const MASK_ICONS: Record<string, string> = {
  "custom:bullet": "/icons/timeclass/bullet.png",
  "custom:blitz": "/icons/timeclass/blitz.png",
  "custom:rapid": "/icons/timeclass/rapid.png",
};

export default function TimeClassIcon({
  icon,
  color,
  size = 20,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  const mask = MASK_ICONS[icon];
  if (mask) {
    return (
      <span
        aria-hidden="true"
        style={{
          display: "inline-block",
          flexShrink: 0,
          width: size,
          height: size,
          backgroundColor: color,
          WebkitMaskImage: `url(${mask})`,
          maskImage: `url(${mask})`,
          WebkitMaskSize: "contain",
          maskSize: "contain",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskPosition: "center",
          maskPosition: "center",
        }}
      />
    );
  }
  return <Icon icon={icon} width={size} color={color} />;
}
