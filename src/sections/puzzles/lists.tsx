/** Auswahl nach Thema bzw. Eröffnung. */
import { api } from "@/lib/api";
import { formatNumber, tx } from "@/lib/i18n";
import { loadIndex } from "@/lib/puzzles/data";
import {
  openingName,
  openingTag,
  THEME_CATEGORIES,
} from "@/lib/puzzles/themes";
import { COLORS } from "@/sections/appShell/theme";
import { Icon } from "@iconify/react";
import {
  Box,
  ButtonBase,
  CircularProgress,
  TextField,
  Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Header, LoadError, SectionTitle } from "./common";

export const useIndex = () =>
  useQuery({
    queryKey: ["puzzle-index"],
    queryFn: loadIndex,
    staleTime: Infinity,
  });

const Search = ({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) => (
  <TextField
    size="small"
    hiddenLabel
    placeholder={label}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    slotProps={{ htmlInput: { "aria-label": label } }}
  />
);

export function ThemeList({
  onBack,
  onPick,
}: {
  onBack: () => void;
  onPick: (theme: string) => void;
}) {
  const index = useIndex();
  const [q, setQ] = useState("");
  const find = q.trim().toLowerCase();
  return (
    <Box px={2} pt={1} pb={4} data-testid="puzzle-themes">
      <Header title={tx("Themen", "Puzzle themes")} onBack={onBack} />
      <Search
        value={q}
        onChange={setQ}
        label={tx("Thema suchen", "Search themes")}
      />
      {index.isError ? (
        <LoadError onRetry={() => index.refetch()} />
      ) : (
        THEME_CATEGORIES.map((c) => {
          const themes = c.themes.filter(
            (t) =>
              (!index.data || index.data.themes[t.key]) &&
              (!find || `${t.name} ${t.desc}`.toLowerCase().includes(find))
          );
          if (!themes.length) return null;
          return (
            <Box key={c.key}>
              <SectionTitle>{c.name}</SectionTitle>
              <Box display="flex" flexDirection="column" gap={0.75}>
                {themes.map((t) => (
                  <ButtonBase
                    key={t.key}
                    onClick={() => onPick(t.key)}
                    data-testid={`theme-${t.key}`}
                    sx={{
                      display: "block",
                      textAlign: "left",
                      p: 1.25,
                      borderRadius: 2,
                      backgroundColor: COLORS.surface,
                    }}
                  >
                    <Box display="flex" gap={1} alignItems="baseline">
                      <Typography fontWeight={800} fontSize={15} flex={1}>
                        {t.name}
                      </Typography>
                      <Typography fontSize={12} color="text.secondary">
                        {index.data && formatNumber(index.data.themes[t.key].n)}
                      </Typography>
                    </Box>
                    <Typography fontSize={12.5} color="text.secondary">
                      {t.desc}
                    </Typography>
                  </ButtonBase>
                ))}
              </Box>
            </Box>
          );
        })
      )}
    </Box>
  );
}

export function OpeningList({
  onBack,
  onPick,
}: {
  onBack: () => void;
  onPick: (opening: string) => void;
}) {
  const index = useIndex();
  const stats = useQuery({
    queryKey: ["stats"],
    queryFn: api.stats,
    staleTime: 60_000,
  });
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const find = q.trim().toLowerCase();

  /** Am häufigsten selbst gespielte Eröffnungen (aus analysierten Partien) */
  const mine = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of stats.data ?? []) {
      const tag = e.summary?.ext?.opening && openingTag(e.summary.ext.opening);
      if (tag && index.data?.openings[tag]) n.set(tag, (n.get(tag) ?? 0) + 1);
    }
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [stats.data, index.data]);

  const families = useMemo(
    () =>
      Object.entries(index.data?.openings ?? {}).flatMap(([tag, f]) => {
        const all = Object.entries(f.v);
        if (!find) return [{ tag, n: f.n, v: all }];
        const self = openingName(tag).toLowerCase().includes(find);
        const v = all.filter(([o]) =>
          openingName(o).toLowerCase().includes(find)
        );
        return self || v.length ? [{ tag, n: f.n, v: self ? all : v }] : [];
      }),
    [index.data, find]
  );

  const row = (tag: string, n: number, name: string, indent = false) => (
    <ButtonBase
      key={tag}
      onClick={() => onPick(tag)}
      data-testid={`opening-${tag}`}
      sx={{
        display: "flex",
        flex: 1,
        minWidth: 0,
        gap: 1,
        textAlign: "left",
        px: 1.25,
        py: indent ? 0.9 : 1.25,
        pl: indent ? 2.5 : 1.25,
      }}
    >
      <Typography
        fontWeight={indent ? 500 : 800}
        fontSize={indent ? 13.5 : 15}
        flex={1}
      >
        {name}
      </Typography>
      <Typography fontSize={12} color="text.secondary">
        {formatNumber(n)}
      </Typography>
    </ButtonBase>
  );

  return (
    <Box px={2} pt={1} pb={4} data-testid="puzzle-openings">
      <Header
        title={tx("Nach Eröffnung", "Puzzles by opening")}
        onBack={onBack}
      />
      <Search
        value={q}
        onChange={setQ}
        label={tx("Eröffnung suchen", "Search openings")}
      />
      {index.isError ? (
        <LoadError onRetry={() => index.refetch()} />
      ) : !index.data ? (
        <Box textAlign="center" py={5}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          {!find && mine.length > 0 && (
            <>
              <SectionTitle>
                {tx("Deine häufigsten Eröffnungen", "Openings you play most")}
              </SectionTitle>
              <Box
                sx={{ backgroundColor: COLORS.surface, borderRadius: 2 }}
                data-testid="my-openings"
              >
                {mine.map(([tag]) => (
                  <Box key={tag} display="flex">
                    {row(tag, index.data.openings[tag].n, openingName(tag))}
                  </Box>
                ))}
              </Box>
            </>
          )}
          <SectionTitle>{tx("Alle Eröffnungen", "All openings")}</SectionTitle>
          <Box display="flex" flexDirection="column" gap={0.75}>
            {families.map((f) => {
              const expanded = open === f.tag || (!!find && f.v.length < 30);
              return (
                <Box
                  key={f.tag}
                  sx={{ backgroundColor: COLORS.surface, borderRadius: 2 }}
                >
                  <Box display="flex">
                    {row(f.tag, f.n, openingName(f.tag))}
                    {f.v.length > 0 && (
                      <ButtonBase
                        aria-label={tx(
                          `Varianten: ${openingName(f.tag)}`,
                          `Variations: ${openingName(f.tag)}`
                        )}
                        onClick={() => setOpen(expanded ? null : f.tag)}
                        sx={{ width: 48 }}
                      >
                        <Icon
                          icon={
                            expanded ? "mdi:chevron-up" : "mdi:chevron-down"
                          }
                          width={22}
                        />
                      </ButtonBase>
                    )}
                  </Box>
                  {expanded &&
                    f.v.map(([tag, n]) => (
                      <Box key={tag} display="flex">
                        {row(
                          tag,
                          n,
                          openingName(tag).slice(f.tag.length + 1),
                          true
                        )}
                      </Box>
                    ))}
                </Box>
              );
            })}
          </Box>
        </>
      )}
    </Box>
  );
}
