import { Icon } from "@iconify/react";

/** Patrone schräg nach rechts oben – wie das bekannte Bullet-Symbol. */
const BulletIcon = ({ size, color }: { size: number; color: string }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <g transform="rotate(45 12 12)">
      <path
        d="M8.2 19.2V10.6C8.2 6.4 9.9 3.4 12 1.6c2.1 1.8 3.8 4.8 3.8 9v8.6z"
        fill={color}
      />
      <path d="M8.2 11.2h7.6v1.5H8.2z" fill="rgba(0,0,0,0.28)" />
      <rect x="7.3" y="19.2" width="9.4" height="3.2" rx="0.9" fill={color} />
      <path
        d="M10 10.4C10 7 11 4.8 12 3.6v6.8z"
        fill="rgba(255,255,255,0.35)"
      />
    </g>
  </svg>
);

export default function TimeClassIcon({
  icon,
  color,
  size = 20,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  if (icon === "custom:bullet") return <BulletIcon size={size} color={color} />;
  return <Icon icon={icon} width={size} color={color} />;
}
