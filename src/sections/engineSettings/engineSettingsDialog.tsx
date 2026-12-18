import Slider from "@/components/slider";
import { EngineName } from "@/types/enums";
import {
  MenuItem,
  Select,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  FormControl,
  InputLabel,
  OutlinedInput,
  DialogActions,
  Typography,
  Grid2 as Grid,
} from "@mui/material";
import {
  engineNameAtom,
  engineDepthAtom,
  engineMultiPvAtom,
  engineWorkersNbAtom,
} from "../analysis/states";
import ArrowOptions from "./arrowOptions";
import { useAtomLocalStorage } from "@/hooks/useAtomLocalStorage";
import { useEffect } from "react";
import { isEngineSupported } from "@/lib/engine/shared";
import { useAtom } from "jotai";
import { boardHueAtom } from "@/components/board/states";
import { DEFAULT_ENGINE, ENGINE_LABELS, STRONGEST_ENGINE } from "@/constants";
import { getRecommendedWorkersNb } from "@/lib/engine/worker";
import { tx } from "@/lib/i18n";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function EngineSettingsDialog({ open, onClose }: Props) {
  const [depth, setDepth] = useAtomLocalStorage(
    "engine-depth",
    engineDepthAtom
  );
  const [multiPv, setMultiPv] = useAtomLocalStorage(
    "engine-multi-pv",
    engineMultiPvAtom
  );
  const [engineName, setEngineName] = useAtomLocalStorage(
    "engine-name",
    engineNameAtom
  );
  const [boardHue, setBoardHue] = useAtom(boardHueAtom);
  const [engineWorkersNb, setEngineWorkersNb] = useAtom(engineWorkersNbAtom);

  useEffect(() => {
    if (!isEngineSupported(engineName)) {
      setEngineName(DEFAULT_ENGINE);
    }
  }, [setEngineName, engineName]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle variant="h5" sx={{ paddingBottom: 1 }}>
        {tx("Einstellungen", "Settings")}
      </DialogTitle>
      <DialogContent sx={{ paddingBottom: 0 }}>
        <Grid
          container
          justifyContent="center"
          alignItems="center"
          paddingTop={1}
          spacing={3}
          size={12}
        >
          <Grid
            container
            justifyContent="center"
            size={{ xs: 12, sm: 7, md: 8 }}
          >
            <Typography variant="body2">
              {tx(
                `${ENGINE_LABELS[DEFAULT_ENGINE].small} ist die Standard-Engine, wenn dein Gerät sie unterstützt. Sie bietet die beste Balance aus Tempo und Spielstärke. ${ENGINE_LABELS[STRONGEST_ENGINE].small} ist die stärkste Engine; sie braucht einmalig einen Download von ${ENGINE_LABELS[STRONGEST_ENGINE].sizeMb} MB und rechnet deutlich aufwendiger.`,
                `${ENGINE_LABELS[DEFAULT_ENGINE].small} is the default engine if your device support its requirements. It offers the best balance between speed and strength. ${ENGINE_LABELS[STRONGEST_ENGINE].small} is the strongest engine available, note that it requires a one time download of ${ENGINE_LABELS[STRONGEST_ENGINE].sizeMb}MB and is much more compute intensive.`
              )}
            </Typography>
          </Grid>

          <Grid
            container
            justifyContent="center"
            size={{ xs: 12, sm: 5, md: 4 }}
          >
            <FormControl variant="outlined">
              <InputLabel id="dialog-select-label">Engine</InputLabel>
              <Select
                labelId="dialog-select-label"
                id="dialog-select"
                displayEmpty
                input={<OutlinedInput label="Engine" />}
                value={engineName}
                onChange={(e) => setEngineName(e.target.value as EngineName)}
                sx={{ width: 280, maxWidth: "100%" }}
              >
                {Object.values(EngineName).map((engine) => (
                  <MenuItem
                    key={engine}
                    value={engine}
                    disabled={!isEngineSupported(engine)}
                  >
                    {ENGINE_LABELS[engine].full}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Slider
            label={tx("Maximale Tiefe", "Maximum depth")}
            value={depth}
            setValue={setDepth}
            min={10}
            max={30}
            marksFilter={2}
          />

          <Slider
            label={tx("Anzahl der Varianten", "Number of lines")}
            value={multiPv}
            setValue={setMultiPv}
            min={2}
            max={6}
            marksFilter={1}
            size={6}
          />

          <ArrowOptions />

          <Grid
            container
            justifyContent="center"
            size={{ xs: 12, sm: 8, md: 9 }}
          >
            <Slider
              label={tx("Farbton des Bretts", "Board hue")}
              value={boardHue}
              setValue={setBoardHue}
              min={0}
              max={360}
            />
          </Grid>

          <Grid
            container
            justifyContent="center"
            alignItems="center"
            size={{ xs: 12, md: 11 }}
          >
            <Slider
              label={tx("Anzahl der Threads", "Number of threads")}
              value={engineWorkersNb}
              setValue={setEngineWorkersNb}
              min={1}
              max={12}
              marksFilter={1}
              infoContent={
                <>
                  {tx(
                    `Mehr Threads analysieren schneller – aber nur, wenn dein Gerät sie schafft, sonst kann es sogar langsamer werden. Der geschätzte beste Wert für dein Gerät ist ${getRecommendedWorkersNb()}. Wegen Datenschutzregeln mancher Browser kann dieser Wert zu niedrig sein. Probier ruhig verschiedene Werte aus.`,
                    `More threads means faster analysis, but only if your device can handle them, otherwise it may have the opposite effect. The estimated optimal value for your device is ${getRecommendedWorkersNb()}. Due to privacy restrictions in some browsers, this value might be underestimated. Don't hesitate to try different values to find the best one for your device.`
                  )}
                </>
              }
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ m: 1 }}>
        <Button variant="contained" onClick={onClose}>
          {tx("Schließen", "Close")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
