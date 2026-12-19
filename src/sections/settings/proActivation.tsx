import { useAuth } from "@/hooks/useAuth";
import { api, errorText } from "@/lib/api";
import { tx } from "@/lib/i18n";
import { Alert, Box, Button, TextField, Typography } from "@mui/material";
import { SubmitEvent, useState } from "react";

/** Lizenzcode eingeben, um das Konto auf Pro umzustellen */
export default function ProActivation({ onDone }: { onDone: () => void }) {
  const { setUser } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      setUser(await api.activatePro(code));
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box component="form" onSubmit={submit} data-testid="pro-activation">
      <Typography variant="body2" color="text.secondary" mb={2}>
        {tx(
          "Mit Pro schaltest du die Advanced-Kurse frei. Gib dafür deinen Lizenzcode ein.",
          "Pro unlocks the Advanced courses. Enter your licence code to activate it."
        )}
      </Typography>
      <TextField
        fullWidth
        size="small"
        label={tx("Lizenzcode", "Licence code")}
        placeholder="PRO-XXXX-XXXX-XXXX"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoComplete="off"
        slotProps={{
          htmlInput: {
            "data-testid": "pro-code",
            spellCheck: false,
            autoCapitalize: "characters",
          },
        }}
      />
      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }} data-testid="pro-error">
          {error}
        </Alert>
      )}
      <Button
        type="submit"
        variant="contained"
        fullWidth
        disabled={!code.trim() || busy}
        sx={{ mt: 1.5 }}
        data-testid="pro-submit"
      >
        {tx("Freischalten", "Activate")}
      </Button>
    </Box>
  );
}
