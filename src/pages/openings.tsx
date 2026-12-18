import { PageTitle } from "@/components/pageTitle";
import { APP_NAME } from "@/config/app";
import { CLASSIFICATION_COLORS } from "@/constants";
import {
  COURSES,
  Course,
  CourseSide,
  fenAt,
  findLesson,
  isLearnerMove,
  Lesson,
  loadCourseProgress,
  nextLesson,
  numberedSan,
  ProgressMap,
  saveLessonResult,
  searchCourses,
} from "@/lib/openingCourses";
import { toDisplaySan } from "@/lib/review/chessText";
import { playSoundFromMove } from "@/lib/sounds";
import { COLORS } from "@/sections/appShell/theme";
import ReviewBoard from "@/sections/review/reviewBoard";
import { MoveClassification as C } from "@/types/enums";
import { Icon } from "@iconify/react";
import {
  Box,
  Button,
  ButtonBase,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from "@mui/material";
import { Chess } from "chess.js";
import { useRouter } from "next/router";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Arrow } from "react-chessboard/dist/chessboard/types";

const useBoardWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const update = () => {
      const width = ref.current?.clientWidth ?? 320;
      const vh = window.visualViewport?.height ?? window.innerHeight;
      setW(Math.max(240, Math.min(width, vh - 340)));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return { ref, w };
};

const useProgress = () => {
  const [progress, setProgress] = useState<ProgressMap>({});
  useEffect(() => setProgress(loadCourseProgress()), []);
  return [progress, setProgress] as const;
};

export default function OpeningsPage() {
  const router = useRouter();
  const lessonId =
    typeof router.query.l === "string" ? router.query.l : undefined;
  const courseId =
    typeof router.query.c === "string" ? router.query.c : undefined;
  const found = findLesson(lessonId);
  const course = COURSES.find((c) => c.id === courseId);

  if (found)
    return (
      <LessonView
        key={`${found.lesson.id}-${router.query.r ?? ""}`}
        {...found}
      />
    );
  if (course) return <CourseView course={course} />;
  return <Overview />;
}

// ---------- Übersicht ----------

const ProgressBar = ({ value }: { value: number }) => (
  <Box
    height={6}
    borderRadius={3}
    sx={{ backgroundColor: COLORS.surfaceRaised, overflow: "hidden" }}
  >
    <Box
      height="100%"
      width={`${Math.round(value * 100)}%`}
      sx={{ backgroundColor: COLORS.green, transition: "width .4s" }}
    />
  </Box>
);

const solvedCount = (course: Course, progress: ProgressMap) =>
  course.lessons.filter((l) => progress[l.id]?.done).length;

const GROUPS: { side: CourseSide; title: string; swatch: string }[] = [
  { side: "w", title: "Mit Weiß", swatch: "#f4f4f2" },
  { side: "b", title: "Mit Schwarz", swatch: "#1f1e1c" },
  {
    side: "both",
    title: "Beide Farben",
    swatch: "linear-gradient(135deg, #f4f4f2 50%, #1f1e1c 50%)",
  },
];

function CourseCard({
  course: c,
  progress,
}: {
  course: Course;
  progress: ProgressMap;
}) {
  const router = useRouter();
  const solved = solvedCount(c, progress);
  return (
    <ButtonBase
      data-testid={`course-${c.id}`}
      onClick={() => router.push(`/openings?c=${c.id}`)}
      sx={{
        display: "block",
        textAlign: "left",
        p: 1.75,
        borderRadius: 3,
        backgroundColor: COLORS.surface,
      }}
    >
      <Box display="flex" alignItems="center" gap={1.5}>
        <Icon icon="mdi:book-open-variant" width={30} color={COLORS.green} />
        <Box flex={1} minWidth={0}>
          <Typography fontWeight={900} fontSize={17}>
            {c.title}
          </Typography>
          <Typography
            fontSize={13}
            color="text.secondary"
            sx={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {c.sub}
          </Typography>
        </Box>
        <Icon icon="mdi:chevron-right" width={24} />
      </Box>
      <Box display="flex" alignItems="center" gap={1} mt={1.25}>
        <Box flex={1}>
          <ProgressBar value={solved / c.lessons.length} />
        </Box>
        <Typography fontSize={12} color="text.secondary">
          {solved}/{c.lessons.length} Lektionen
        </Typography>
      </Box>
    </ButtonBase>
  );
}

function SearchResults({
  query,
  progress,
}: {
  query: string;
  progress: ProgressMap;
}) {
  const router = useRouter();
  const results = searchCourses(query);
  if (!results.length)
    return (
      <Typography
        data-testid="opening-search-empty"
        color="text.secondary"
        fontSize={14}
        mt={2.5}
        textAlign="center"
      >
        Nichts gefunden. Versuch es mit dem Namen der Eröffnung (z. B.
        „Spanisch“, „Ruy Lopez“, „Najdorf“) oder einem Zug wie „Nf3“.
      </Typography>
    );
  return (
    <Box data-testid="opening-search-results" mt={2}>
      <Typography fontSize={13} color="text.secondary" mb={1}>
        {results.length} {results.length === 1 ? "Kurs" : "Kurse"} gefunden
      </Typography>
      <Box display="flex" flexDirection="column" gap={1.25}>
        {results.map(({ course, lessons }) => (
          <Box key={course.id}>
            <CourseCard course={course} progress={progress} />
            {lessons.slice(0, 4).map((l) => (
              <ButtonBase
                key={l.id}
                data-testid={`search-lesson-${l.id}`}
                onClick={() => router.push(`/openings?l=${l.id}`)}
                sx={{
                  display: "flex",
                  justifyContent: "flex-start",
                  gap: 1,
                  width: "100%",
                  textAlign: "left",
                  mt: 0.5,
                  ml: 2,
                  px: 1.5,
                  py: 1,
                  borderRadius: 2,
                  backgroundColor: COLORS.surface,
                  maxWidth: "calc(100% - 16px)",
                }}
              >
                <Icon icon="mdi:subdirectory-arrow-right" width={18} />
                <Typography fontSize={14} fontWeight={700}>
                  {l.title}
                </Typography>
              </ButtonBase>
            ))}
            {lessons.length > 4 && (
              <Typography fontSize={12} color="text.secondary" ml={4} mt={0.5}>
                + {lessons.length - 4} weitere Lektionen
              </Typography>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function Overview() {
  const [progress] = useProgress();
  const [query, setQuery] = useState("");
  const lessons = COURSES.reduce((n, c) => n + c.lessons.length, 0);
  return (
    <Box px={2} pt={2} pb={4}>
      <PageTitle title={`${APP_NAME} – Openings`} />
      <Typography variant="h5">Openings</Typography>
      <Typography color="text.secondary" fontSize={14} mt={0.5}>
        {COURSES.length} Eröffnungskurse mit {lessons} Lektionen: Du spielst
        deine Züge selbst, jeder Zug wird erklärt – mit Tipps, wenn du hängst.
      </Typography>

      <TextField
        fullWidth
        size="small"
        placeholder="Eröffnung suchen, z. B. Spanisch, Najdorf, Gambit"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        sx={{ mt: 2 }}
        slotProps={{
          htmlInput: {
            "data-testid": "opening-search",
            "aria-label": "Eröffnung suchen",
            enterKeyHint: "search",
          },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Icon icon="mdi:magnify" width={22} />
              </InputAdornment>
            ),
            endAdornment: query ? (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  aria-label="Suche löschen"
                  onClick={() => setQuery("")}
                >
                  <Icon icon="mdi:close" width={18} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          },
        }}
      />

      {query.trim() && <SearchResults query={query} progress={progress} />}

      {!query.trim() &&
        GROUPS.map((g) => {
          const list = COURSES.filter((c) => c.side === g.side);
          if (!list.length) return null;
          return (
            <Box key={g.side} data-testid={`course-group-${g.side}`} mt={2.5}>
              <Box display="flex" alignItems="center" gap={1} mb={1}>
                <Box
                  width={18}
                  height={18}
                  borderRadius={1}
                  border={`1px solid ${COLORS.border}`}
                  sx={{ background: g.swatch }}
                />
                <Typography fontWeight={900} fontSize={18}>
                  {g.title}
                </Typography>
                <Typography fontSize={13} color="text.secondary">
                  {list.length} Kurse
                </Typography>
              </Box>
              <Box display="flex" flexDirection="column" gap={1.25}>
                {list.map((c) => (
                  <CourseCard key={c.id} course={c} progress={progress} />
                ))}
              </Box>
            </Box>
          );
        })}

      <Typography fontSize={12} color="text.secondary" mt={3}>
        Kursinhalte (übersetzt): OpenRep (CC BY-SA 4.0), Opening Gym
        (MIT-Lizenz) und chess-opening-coach von Sacha Storz (MIT-Lizenz). Die
        übersetzten OpenRep-Kurse stehen ebenfalls unter CC BY-SA 4.0.
      </Typography>
    </Box>
  );
}

// ---------- Kurs ----------

function CourseView({ course }: { course: Course }) {
  const router = useRouter();
  const [progress] = useProgress();
  const next = nextLesson(course, progress);
  return (
    <Box px={2} pt={1.5} pb={4}>
      <PageTitle title={`${APP_NAME} – ${course.title}`} />
      <Button
        size="small"
        onClick={() => router.push("/openings")}
        startIcon={<Icon icon="mdi:chevron-left" />}
      >
        Alle Kurse
      </Button>
      <Typography variant="h5" mt={0.5}>
        {course.title}
      </Typography>
      <Typography color="text.secondary" fontSize={14}>
        {course.sub}
      </Typography>
      {course.description && (
        <Typography color="text.secondary" fontSize={13.5} mt={1}>
          {course.description}
        </Typography>
      )}
      {course.ideas && (
        <Box
          component="ul"
          data-testid="course-ideas"
          sx={{ pl: 2.5, my: 1, color: "text.secondary", fontSize: 13.5 }}
        >
          {course.ideas.map((idea) => (
            <li key={idea}>{idea}</li>
          ))}
        </Box>
      )}

      <Button
        variant="contained"
        fullWidth
        size="large"
        onClick={() => router.push(`/openings?l=${next.id}`)}
        sx={{ mt: 2, height: 52, fontSize: 17, fontWeight: 800 }}
        startIcon={<Icon icon="mdi:play" width={24} />}
      >
        {solvedCount(course, progress) ? "Weiterlernen" : "Kurs starten"}
      </Button>

      <Box display="flex" flexDirection="column" gap={1} mt={2}>
        {course.lessons.map((l, i) => {
          const p = progress[l.id];
          const icon = p?.perfect
            ? "mdi:check-circle"
            : p?.done
              ? "mdi:check-circle-outline"
              : "mdi:circle-outline";
          const chapter =
            l.chapter && l.chapter !== course.lessons[i - 1]?.chapter
              ? l.chapter
              : undefined;
          return (
            <Fragment key={l.id}>
              {chapter && (
                <Typography fontWeight={900} fontSize={15} mt={i ? 1.5 : 0}>
                  {chapter}
                </Typography>
              )}
              <ButtonBase
                data-testid={`lesson-${l.id}`}
                onClick={() => router.push(`/openings?l=${l.id}`)}
                sx={{
                  display: "flex",
                  justifyContent: "flex-start",
                  gap: 1.25,
                  textAlign: "left",
                  p: 1.5,
                  borderRadius: 2.5,
                  backgroundColor: COLORS.surface,
                }}
              >
                <Icon
                  icon={icon}
                  width={24}
                  color={p?.done ? COLORS.green : COLORS.textMuted}
                />
                <Box flex={1} minWidth={0}>
                  <Typography fontWeight={800} fontSize={15}>
                    {i + 1}. {l.title}
                    {l.tag && (
                      <Box
                        component="span"
                        sx={{
                          ml: 1,
                          px: 0.75,
                          py: 0.1,
                          borderRadius: 1,
                          fontSize: 11,
                          fontWeight: 800,
                          verticalAlign: "middle",
                          backgroundColor: COLORS.surfaceRaised,
                          color:
                            l.tag === "Nebenvariante"
                              ? "text.secondary"
                              : COLORS.loss,
                        }}
                      >
                        {l.tag}
                      </Box>
                    )}
                  </Typography>
                  {l.goal && (
                    <Typography fontSize={12.5} color="text.secondary">
                      {l.goal}
                    </Typography>
                  )}
                </Box>
              </ButtonBase>
            </Fragment>
          );
        })}
      </Box>
    </Box>
  );
}

// ---------- Lektion ----------

const Note = ({ title, text }: { title: string; text?: string }) => (
  <Box data-testid="opening-reply">
    <Typography fontWeight={800} fontSize={14}>
      {title}
    </Typography>
    {text && (
      <Typography fontSize={14} mt={0.25} color="text.secondary">
        {text}
      </Typography>
    )}
  </Box>
);

type Feedback =
  | { kind: "info"; title: string; text?: string }
  | { kind: "ok"; title: string; text?: string }
  | { kind: "wrong"; title: string; text?: string };

function LessonView({
  course,
  lesson,
  index,
}: {
  course: Course;
  lesson: Lesson;
  index: number;
}) {
  const router = useRouter();
  const { ref, w } = useBoardWidth();
  const total = lesson.moves.length;
  const [ply, setPly] = useState(lesson.drillStartPly);
  const [hint, setHint] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [lastOk, setLastOk] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(() => {
    const start = lesson.drillStartPly;
    if (!start)
      return {
        kind: "info",
        title: lesson.title,
        text:
          lesson.intro ?? (lesson.goal ? `Ziel: ${lesson.goal}` : undefined),
      };
    const intro = lesson.moves
      .slice(0, start)
      .map((m, i) => (i % 2 === 0 || i === 0 ? numberedSan(i, m.san) : m.san))
      .join(" ");
    return {
      kind: "info",
      title: `${lesson.title}: ${toDisplaySan(intro)}`,
      text: lesson.moves[start - 1]?.comment,
    };
  });
  const [reply, setReply] = useState<{ title: string; text?: string } | null>(
    null
  );
  const done = ply >= total;
  const saved = useRef(false);

  const fen = fenAt(lesson, ply);
  const lastMove = ply > 0 ? lesson.moves[ply - 1] : undefined;
  const expected = lesson.moves[ply];
  const orientation = lesson.side === "w" ? "white" : "black";

  // Züge des Gegners spielt die App selbst
  useEffect(() => {
    if (done || isLearnerMove(lesson, ply)) return;
    const t = setTimeout(() => {
      const m = lesson.moves[ply];
      const c = new Chess(fenAt(lesson, ply));
      playSoundFromMove(c.move(m.san));
      setReply({
        title: `Antwort: ${numberedSan(ply, toDisplaySan(m.san))}`,
        text: m.comment,
      });
      setLastOk(false);
      setPly((p) => p + 1);
    }, 650);
    return () => clearTimeout(t);
  }, [ply, done, lesson]);

  useEffect(() => {
    if (done && !saved.current) {
      saved.current = true;
      saveLessonResult(lesson.id, mistakes);
    }
  }, [done, lesson.id, mistakes]);

  const onMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (done || !expected || !isLearnerMove(lesson, ply)) return false;
      const c = new Chess(fen);
      let m;
      try {
        m = c.move({ from, to, promotion });
      } catch {
        return false;
      }
      const uci = m.from + m.to + (m.promotion ?? "");
      if (uci !== expected.uci) {
        const level = Math.min(3, hint + 1);
        setMistakes((x) => x + 1);
        setHint(level);
        setFeedback({
          kind: "wrong",
          title: `${toDisplaySan(m.san)} ist hier nicht der Kurszug`,
          text:
            level === 1
              ? (expected.hint1 ?? "Versuch es noch einmal.")
              : level === 2
                ? (expected.hint2 ?? expected.hint1)
                : `Spiele ${toDisplaySan(expected.san)} – der Pfeil zeigt den Zug.`,
        });
        return false;
      }
      playSoundFromMove(m);
      setFeedback({
        kind: "ok",
        title: `Richtig: ${numberedSan(ply, toDisplaySan(m.san))}`,
        text: expected.comment,
      });
      setHint(0);
      setReply(null);
      setLastOk(true);
      setPly((p) => p + 1);
      return true;
    },
    [done, expected, lesson, ply, fen, hint]
  );

  const showTip = () => {
    if (!expected) return;
    const level = Math.min(3, hint + 1);
    setHint(level);
    setFeedback({
      kind: "info",
      title: level >= 3 ? "Lösung" : "Tipp",
      text:
        level >= 3
          ? `Spiele ${toDisplaySan(expected.san)} – der Pfeil zeigt den Zug.`
          : level === 2
            ? (expected.hint2 ?? expected.hint1)
            : expected.hint1,
    });
  };

  const arrows: Arrow[] =
    !done && expected && isLearnerMove(lesson, ply) && hint >= 3
      ? [
          [
            expected.uci.slice(0, 2),
            expected.uci.slice(2, 4),
            CLASSIFICATION_COLORS[C.Best],
          ] as Arrow,
        ]
      : [];
  const hintSquare =
    !done && expected && isLearnerMove(lesson, ply) && hint >= 2
      ? expected.uci.slice(0, 2)
      : undefined;
  const next = course.lessons[index + 1];
  const yourTurn = !done && isLearnerMove(lesson, ply);
  const border =
    feedback.kind === "ok"
      ? COLORS.win
      : feedback.kind === "wrong"
        ? COLORS.loss
        : COLORS.green;

  return (
    <Box px={1.5} pt={1.5} pb={3}>
      <PageTitle title={`${APP_NAME} – ${lesson.title}`} />
      <Box display="flex" alignItems="center" gap={1} mb={1}>
        <Button
          size="small"
          onClick={() => router.push(`/openings?c=${course.id}`)}
          startIcon={<Icon icon="mdi:close" />}
        >
          Beenden
        </Button>
        <Box flex={1}>
          <ProgressBar value={ply / total} />
        </Box>
        <Typography fontSize={13} fontWeight={700}>
          {Math.min(ply, total)}/{total}
        </Typography>
      </Box>

      <Box
        ref={ref}
        display="flex"
        justifyContent="center"
        data-testid="opening-board"
      >
        <ReviewBoard
          fen={fen}
          width={w}
          orientation={orientation}
          lastMove={
            hintSquare
              ? { from: hintSquare, to: hintSquare }
              : lastMove
                ? {
                    from: lastMove.uci.slice(0, 2),
                    to: lastMove.uci.slice(2, 4),
                  }
                : undefined
          }
          classification={lastOk && !hintSquare ? C.Book : undefined}
          moveKey={`${lesson.id}-${ply}`}
          arrows={arrows}
          draggable={yourTurn}
          onMove={onMove}
        />
      </Box>

      <Box
        mt={1.25}
        p={1.5}
        borderRadius={2.5}
        sx={{
          backgroundColor: COLORS.surface,
          borderLeft: `4px solid ${border}`,
          minHeight: 92,
        }}
        aria-live="polite"
        data-testid="opening-feedback"
        data-kind={feedback.kind}
      >
        {done ? (
          <>
            <Typography fontWeight={900} fontSize={17} color={COLORS.win}>
              {mistakes === 0
                ? "🏆 Lektion fehlerfrei geschafft!"
                : "✅ Lektion geschafft!"}
            </Typography>
            <Typography fontSize={14} mt={0.5}>
              {(reply ?? feedback).text}
            </Typography>
            <Typography fontSize={13} color="text.secondary" mt={0.5}>
              {mistakes === 0
                ? "Alle Züge auf Anhieb richtig."
                : `${mistakes} ${mistakes === 1 ? "Fehlversuch" : "Fehlversuche"} – wiederhole die Lektion, bis sie sitzt.`}
            </Typography>
          </>
        ) : (
          <>
            {reply && feedback.kind !== "ok" && (
              <Note title={reply.title} text={reply.text} />
            )}
            <Typography
              fontWeight={800}
              mt={reply && feedback.kind !== "ok" ? 1 : 0}
              color={
                feedback.kind === "ok"
                  ? COLORS.win
                  : feedback.kind === "wrong"
                    ? COLORS.loss
                    : undefined
              }
            >
              {feedback.title}
            </Typography>
            {feedback.text && (
              <Typography fontSize={14} mt={0.25}>
                {feedback.text}
              </Typography>
            )}
            {reply && feedback.kind === "ok" && (
              <Box mt={1}>
                <Note title={reply.title} text={reply.text} />
              </Box>
            )}
            {yourTurn && feedback.kind !== "wrong" && (
              <Typography fontSize={13} color="text.secondary" mt={0.5}>
                Du bist am Zug – welcher Zug passt zum Plan?
              </Typography>
            )}
          </>
        )}
      </Box>

      <Box display="flex" gap={1} mt={1.25}>
        {done ? (
          <>
            <Button
              variant="contained"
              color="secondary"
              fullWidth
              sx={{ height: 52 }}
              onClick={() =>
                router.replace(`/openings?l=${lesson.id}&r=${Date.now()}`)
              }
            >
              Nochmal
            </Button>
            <Button
              variant="contained"
              fullWidth
              sx={{ height: 52, fontSize: 17, fontWeight: 800 }}
              onClick={() =>
                router.push(
                  next ? `/openings?l=${next.id}` : `/openings?c=${course.id}`
                )
              }
              endIcon={<Icon icon="mdi:chevron-right" width={24} />}
            >
              {next ? "Weiter" : "Zum Kurs"}
            </Button>
          </>
        ) : (
          <Button
            variant="contained"
            color="secondary"
            fullWidth
            disabled={!yourTurn}
            onClick={showTip}
            startIcon={<Icon icon="mdi:lightbulb-on-outline" />}
            sx={{ height: 52 }}
          >
            {hint >= 2 ? "Lösung zeigen" : "Tipp"}
          </Button>
        )}
      </Box>
    </Box>
  );
}
