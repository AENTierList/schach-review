/** Kleiner Sprachumschalter für die Anmeldeseite (vor dem Registrieren). */
import { getLang, LANGS, setLang } from "@/lib/i18n";
import { COLORS } from "@/sections/appShell/theme";
import { ButtonBase, Stack } from "@mui/material";

export function LoginLanguageSwitch() {
  const lang = getLang();
  return (
    <Stack
      direction="row"
      gap={1}
      role="group"
      aria-label="Sprache · Language"
      mt={0.5}
    >
      {LANGS.map((l) => {
        const active = l.id === lang;
        return (
          <ButtonBase
            key={l.id}
            data-testid={`login-lang-${l.id}`}
            aria-pressed={active}
            onClick={() => !active && setLang(l.id)}
            sx={{
              gap: 0.75,
              px: 1.5,
              py: 0.5,
              borderRadius: 5,
              fontSize: 13,
              fontWeight: 700,
              color: active ? "#fff" : "text.secondary",
              backgroundColor: active ? COLORS.green : COLORS.surface,
            }}
          >
            <span aria-hidden>{l.flag}</span>
            {l.label}
          </ButtonBase>
        );
      })}
    </Stack>
  );
}
