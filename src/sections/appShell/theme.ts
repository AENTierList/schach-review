import { createTheme } from "@mui/material";

/** Dunkles Design, angelehnt an gängige Schach-Apps, mit eigenen Farben. */
export const COLORS = {
  bg: "#302e2b",
  surface: "#262522",
  surfaceRaised: "#3a3835",
  nav: "#21201d",
  border: "#45423e",
  green: "#81b64c",
  greenDark: "#45753c",
  textMuted: "#a7a6a2",
  win: "#81b64c",
  loss: "#e2453b",
  draw: "#a7a6a2",
};

export const appTheme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: COLORS.green, contrastText: "#fff" },
    secondary: { main: COLORS.surface },
    error: { main: COLORS.loss },
    success: { main: COLORS.win },
    background: { default: COLORS.bg, paper: COLORS.surface },
    text: { primary: "#ffffff", secondary: COLORS.textMuted },
    divider: COLORS.border,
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
          boxShadow: `0 4px 0 ${COLORS.greenDark}`,
          "&:hover": {
            boxShadow: `0 4px 0 ${COLORS.greenDark}`,
            backgroundColor: "#95c95f",
          },
          "&:active": {
            transform: "translateY(2px)",
            boxShadow: `0 2px 0 ${COLORS.greenDark}`,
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
          backgroundColor: COLORS.surfaceRaised,
          "&:before, &:after": { display: "none" },
        },
      },
    },
  },
});
