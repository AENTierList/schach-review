import { createTheme, Theme } from "@mui/material";

/** Echte Farbwerte je Modus (für MUI und die CSS-Variablen). */
export const PALETTES = {
  dark: {
    bg: "#302e2b",
    surface: "#262522",
    surfaceRaised: "#3a3835",
    nav: "#21201d",
    border: "#45423e",
    green: "#81b64c",
    greenDark: "#45753c",
    textMuted: "#a7a6a2",
    text: "#ffffff",
    win: "#81b64c",
    loss: "#e2453b",
    draw: "#a7a6a2",
  },
  light: {
    bg: "#f3f1ec",
    surface: "#ffffff",
    surfaceRaised: "#e9e6df",
    nav: "#ffffff",
    border: "#d9d5cc",
    green: "#6c9d3a",
    greenDark: "#4a7a26",
    textMuted: "#6b6862",
    text: "#1d1c1a",
    win: "#5d9a2e",
    loss: "#d23a30",
    draw: "#86837d",
  },
} as const;

export type PaletteKey = keyof (typeof PALETTES)["dark"];

/**
 * Farben für `sx`/Styles: CSS-Variablen, damit heller und dunkler Modus ohne
 * Neuberechnung wechseln. (Für Canvas o. Ä. PALETTES direkt verwenden.)
 */
export const COLORS = Object.fromEntries(
  Object.keys(PALETTES.dark).map((k) => [k, `var(--c-${k})`])
) as Record<PaletteKey, string>;

export const cssVars = (mode: "dark" | "light") =>
  Object.fromEntries(
    Object.entries(PALETTES[mode]).map(([k, v]) => [`--c-${k}`, v])
  );

const themes: Partial<Record<"dark" | "light", Theme>> = {};

export const appThemeFor = (mode: "dark" | "light"): Theme => {
  if (themes[mode]) return themes[mode]!;
  const P = PALETTES[mode];
  const theme = createTheme({
    palette: {
      mode,
      primary: { main: P.green, contrastText: "#fff" },
      secondary: { main: P.surface },
      error: { main: P.loss },
      success: { main: P.win },
      background: { default: P.bg, paper: P.surface },
      text: { primary: P.text, secondary: P.textMuted },
      divider: P.border,
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: "Roboto, system-ui, -apple-system, sans-serif",
      button: { textTransform: "none", fontWeight: 700 },
      h5: { fontWeight: 800 },
      h6: { fontWeight: 700 },
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: { minHeight: 44, borderRadius: 10 },
          containedPrimary: {
            boxShadow: `0 4px 0 ${P.greenDark}`,
            "&:hover": {
              boxShadow: `0 4px 0 ${P.greenDark}`,
              backgroundColor: mode === "dark" ? "#95c95f" : "#7aad46",
            },
            "&:active": {
              transform: "translateY(2px)",
              boxShadow: `0 2px 0 ${P.greenDark}`,
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: { root: { minWidth: 44, minHeight: 44 } },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
      MuiTextField: { defaultProps: { variant: "filled", fullWidth: true } },
      MuiFilledInput: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            backgroundColor: P.surfaceRaised,
            // 16 px verhindert das automatische Hineinzoomen auf iOS
            fontSize: 16,
            "&:before, &:after": { display: "none" },
          },
        },
      },
    },
  });
  themes[mode] = theme;
  return theme;
};

/** Für bestehenden Code: das dunkle Design */
export const appTheme = appThemeFor("dark");
