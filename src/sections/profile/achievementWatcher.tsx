/** Zeigt neu freigeschaltete Erfolge mit Animation (einmal je Erfolg). */
import { useAchievements } from "@/hooks/useAchievements";
import { Achievement, markSeen, seenAchievements } from "@/lib/achievements";
import { COLORS } from "@/sections/appShell/theme";
import { Box, Button, Dialog, Typography } from "@mui/material";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import AchievementBadge from "./achievementBadge";
import { tx } from "@/lib/i18n";

const CONFETTI = [
  "#81b64c",
  "#1baca6",
  "#f7c631",
  "#e273a8",
  "#5c8bb0",
  "#e6912c",
];

export default function AchievementWatcher() {
  const router = useRouter();
  const list = useAchievements();
  const [fresh, setFresh] = useState<Achievement[]>([]);

  useEffect(() => {
    // nicht mitten in der Review stören
    if (!list || router.pathname === "/review") return;
    const seen = seenAchievements();
    const unlocked = list.filter((x) => x.progress >= 1 && !seen.has(x.a.id));
    if (unlocked.length) setFresh(unlocked.map((x) => x.a));
  }, [list, router.pathname]);

  const close = () => {
    markSeen(fresh.map((a) => a.id));
    setFresh([]);
  };

  const main = fresh[0];
  return (
    <Dialog
      open={!!main}
      onClose={close}
      PaperProps={{
        sx: {
          borderRadius: 4,
          overflow: "visible",
          backgroundColor: COLORS.surface,
          width: "min(92vw, 360px)",
        },
      }}
    >
      {main && (
        <Box
          p={3}
          pt={4}
          textAlign="center"
          position="relative"
          data-testid="achievement-dialog"
        >
          <style>{`
            @keyframes badgePop { 0% { transform: scale(0) rotate(-30deg); } 70% { transform: scale(1.15) rotate(6deg); } 100% { transform: scale(1) rotate(0); } }
            @keyframes confetti { 0% { transform: translate(0,0) rotate(0); opacity: 1; } 100% { transform: translate(var(--dx), var(--dy)) rotate(540deg); opacity: 0; } }
            @keyframes shine { 0% { opacity: 0; transform: scale(.4); } 40% { opacity: .9; } 100% { opacity: 0; transform: scale(1.8); } }
          `}</style>
          <Box
            position="absolute"
            left="50%"
            top={70}
            width={0}
            height={0}
            sx={{ pointerEvents: "none" }}
          >
            <Box
              sx={{
                position: "absolute",
                left: -70,
                top: -70,
                width: 140,
                height: 140,
                borderRadius: "50%",
                background: `radial-gradient(circle, ${main.color}88, transparent 70%)`,
                animation: "shine 1.2s ease-out both",
              }}
            />
            {Array.from({ length: 28 }).map((_, i) => {
              const angle = (i / 28) * Math.PI * 2;
              const dist = 90 + (i % 5) * 18;
              return (
                <Box
                  key={i}
                  sx={{
                    position: "absolute",
                    width: i % 3 ? 7 : 5,
                    height: i % 3 ? 11 : 5,
                    borderRadius: i % 3 ? "2px" : "50%",
                    backgroundColor: CONFETTI[i % CONFETTI.length],
                    "--dx": `${Math.cos(angle) * dist}px`,
                    "--dy": `${Math.sin(angle) * dist + 40}px`,
                    animation: `confetti 1.3s ${0.15 + (i % 4) * 0.04}s cubic-bezier(.1,.8,.3,1) both`,
                  }}
                />
              );
            })}
          </Box>
          <AchievementBadge
            a={main}
            progress={1}
            size={96}
            showText={false}
            animate
          />
          <Typography
            mt={2}
            fontSize={12}
            fontWeight={800}
            color={main.color}
            letterSpacing={1}
          >
            {tx("ERFOLG FREIGESCHALTET", "ACHIEVEMENT UNLOCKED")}
          </Typography>
          <Typography variant="h6" fontWeight={900}>
            {main.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            {main.description}
          </Typography>
          {fresh.length > 1 && (
            <Box
              display="flex"
              justifyContent="center"
              gap={1}
              mt={2}
              flexWrap="wrap"
            >
              {fresh.slice(1, 6).map((a) => (
                <AchievementBadge
                  key={a.id}
                  a={a}
                  progress={1}
                  size={40}
                  showText={false}
                />
              ))}
              {fresh.length > 6 && (
                <Typography alignSelf="center" fontWeight={800}>
                  +{fresh.length - 6}
                </Typography>
              )}
            </Box>
          )}
          <Button
            variant="contained"
            fullWidth
            sx={{ mt: 2.5 }}
            onClick={close}
          >
            {fresh.length > 1
              ? tx(
                  `Super! (${fresh.length} neue Erfolge)`,
                  `Awesome! (${fresh.length} new achievements)`
                )
              : tx("Super!", "Awesome!")}
          </Button>
        </Box>
      )}
    </Dialog>
  );
}
