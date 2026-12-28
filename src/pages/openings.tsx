import { useUserDataVersion } from "@/hooks/useUserDataSync";
import { PageTitle } from "@/components/pageTitle";
import ProBadge from "@/components/proBadge";
import { useAuth } from "@/hooks/useAuth";
import type { AppUser } from "@/lib/api";
import { APP_NAME } from "@/config/app";
import { CLASSIFICATION_COLORS } from "@/constants";
import {
  COURSE_LEVELS,
  COURSES,
  Course,
  CourseKind,
  CourseLevel,
  courseKind,
  courseLevel,
  CourseSide,
  fenAt,
  findLesson,
  isLearnerMove,
  Lesson,
  loadCourseLevel,
  loadCourseProgress,
  nextLesson,
  numberedSan,
  ProgressMap,
  saveCourseLevel,
  saveLessonResult,
  searchCourses,
} from "@/lib/openingCourses";
import { STUDY_COLORS } from "@/lib/masterclasses";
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
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { Chess } from "chess.js";
import { useRouter } from "next/router";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Arrow } from "react-chessboard/dist/chessboard/types";
import { tx } from "@/lib/i18n";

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
  const synced = useUserDataVersion();
  useEffect(() => setProgress(loadCourseProgress()), [synced]);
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
  const { user, isLoading } = useAuth();
  const target = found?.course ?? course;
  // Advanced-Kurse nur mit Pro-Konto
  if (target && isLocked(target, user)) return isLoading ? null : <ProLocked />;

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

// ---------- Pro-Sperre ----------

const isLocked = (c: Course, user: AppUser | null) =>
  courseLevel(c) === "advanced" && !user?.pro;

function ProLocked() {
  const router = useRouter();
  return (
    <Box px={2} pt={6} pb={4} textAlign="center" data-testid="pro-locked">
      <PageTitle title={`${APP_NAME} – Pro`} />
      <Icon icon="mdi:lock" width={56} color="#5596f2" />
      <Typography variant="h5" mt={1.5}>
        <ProBadge />
        {tx("Nur für Pro-Konten", "Pro accounts only")}
      </Typography>
      <Typography color="text.secondary" fontSize={15} mt={1.5}>
        {tx(
          "Die Advanced-Kurse sind mit einem Pro-Konto verfügbar. Du kannst Pro in den Einstellungen mit einem Lizenzcode freischalten.",
          "The Advanced courses are available with a Pro account. You can activate Pro in the settings with a licence code."
        )}
      </Typography>
      <Button
        variant="contained"
        fullWidth
        sx={{ mt: 3 }}
        onClick={() => router.push("/settings")}
        data-testid="pro-locked-settings"
      >
        {tx("Pro freischalten", "Activate Pro")}
      </Button>
      <Button fullWidth sx={{ mt: 1 }} onClick={() => router.push("/openings")}>
        {tx("Zurück zu den Kursen", "Back to courses")}
      </Button>
    </Box>
  );
}

function ProHint() {
  const router = useRouter();
  return (
    <ButtonBase
      data-testid="pro-hint"
      onClick={() => router.push("/settings")}
      sx={{
        mt: 1.25,
        p: 1.5,
        width: "100%",
        borderRadius: 2,
        display: "flex",
        gap: 1.25,
        justifyContent: "flex-start",
        textAlign: "left",
        border: "1px solid #5596f2",
        backgroundColor: "rgba(85, 150, 242, 0.1)",
      }}
    >
      <Icon icon="mdi:lock" width={22} color="#5596f2" />
      <Typography fontSize={13} flex={1}>
        {tx(
          "Advanced-Kurse brauchen ein Pro-Konto. Tippe hier, um Pro in den Einstellungen freizuschalten.",
          "Advanced courses need a Pro account. Tap here to activate Pro in the settings."
        )}
      </Typography>
      <Icon icon="mdi:chevron-right" width={22} />
    </ButtonBase>
  );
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
  { side: "w", title: tx("Mit Weiß", "With White"), swatch: "#f4f4f2" },
  { side: "b", title: tx("Mit Schwarz", "With Black"), swatch: "#1f1e1c" },
  {
    side: "both",
    title: tx("Beide Farben", "Both colours"),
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
  const { user } = useAuth();
  const locked = isLocked(c, user);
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
            <CourseBadge
              label={LEVEL_LABEL[courseLevel(c)]}
              color={LEVEL_COLOR[courseLevel(c)]}
            />
            <CourseBadge
              label={KIND_LABEL[courseKind(c)]}
              color={KIND_COLOR[courseKind(c)]}
            />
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
        <Icon
          icon={locked ? "mdi:lock" : "mdi:chevron-right"}
          width={24}
          color={locked ? COLORS.textMuted : undefined}
          data-testid={locked ? "course-locked" : undefined}
        />
      </Box>
      <Box display="flex" alignItems="center" gap={1} mt={1.25}>
        <Box flex={1}>
          <ProgressBar value={solved / c.lessons.length} />
        </Box>
        <Typography fontSize={12} color="text.secondary">
          {solved}/{c.lessons.length} {tx("Lektionen", "lessons")}
        </Typography>
      </Box>
    </ButtonBase>
  );
}

const LEVEL_LABEL: Record<CourseLevel, string> = {
  basic: "Basic",
  advanced: "Advanced",
};

const ADVANCED_COLOR = "#e5484d";

const LEVEL_COLOR: Record<CourseLevel, string> = {
  basic: "#3e9b5c",
  advanced: ADVANCED_COLOR,
};

const KIND_LABEL: Record<CourseKind, string> = {
  opening: "Opening",
  repertoire: "Repertoire",
  principles: "Principles",
  traps: "Traps",
};

const KIND_COLOR: Record<CourseKind, string> = {
  opening: "#5596f2",
  repertoire: "#8e6bd8",
  principles: "#2a9d8f",
  traps: "#e08a1e",
};

function CourseBadge({ label, color }: { label: string; color: string }) {
  return (
    <Box
      component="span"
      data-testid={`badge-${label.toLowerCase()}`}
      sx={{
        ml: 1,
        display: "inline-block",
        px: 0.75,
        py: 0.25,
        borderRadius: 1,
        fontSize: 11,
        fontWeight: 800,
        verticalAlign: "middle",
        color: "#fff",
        backgroundColor: color,
      }}
    >
      {label}
    </Box>
  );
}

function AdvancedWarning() {
  return (
    <Box
      data-testid="advanced-warning"
      role="note"
      sx={{
        mt: 1.5,
        p: 1.5,
        borderRadius: 2,
        display: "flex",
        gap: 1.25,
        alignItems: "flex-start",
        border: `1px solid ${ADVANCED_COLOR}`,
        backgroundColor: "rgba(229, 72, 77, 0.1)",
      }}
    >
      <Icon
        icon="mdi:alert-outline"
        width={24}
        color={ADVANCED_COLOR}
        style={{ flexShrink: 0 }}
      />
      <Box>
        <Typography fontWeight={800} fontSize={14}>
          {tx("Nicht anfängerfreundlich", "Not beginner-friendly")}
        </Typography>
        <Typography fontSize={13} color="text.secondary" mt={0.25}>
          {tx(
            "Komplette Masterclasses mit sehr langen Varianten, vielen Nebenlinien und tiefer Theorie. Nicht jeder Zug wird erklärt – die Ideen dahinter musst du teils selbst nachvollziehen. Du solltest die Grundlagen der Eröffnung schon können; fang sonst mit Basic an.",
            "Complete masterclasses with very long lines, many sidelines and deep theory. Not every move is explained – sometimes you have to work out the ideas yourself. You should already know the basics of the opening; otherwise start with Basic."
          )}
        </Typography>
      </Box>
    </Box>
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
        {tx(
          "Nichts gefunden. Versuch es mit dem Namen der Eröffnung (z. B. „Spanisch“, „Ruy Lopez“, „Najdorf“) oder einem Zug wie „Nf3“.",
          "Nothing found. Try the name of the opening (e.g. “Ruy Lopez”, “Najdorf”, “French”) or a move like “Nf3”."
        )}
      </Typography>
    );
  return (
    <Box data-testid="opening-search-results" mt={2}>
      <Typography fontSize={13} color="text.secondary" mb={1}>
        {results.length === 1
          ? tx("1 Kurs gefunden", "1 course found")
          : tx(
              `${results.length} Kurse gefunden`,
              `${results.length} courses found`
            )}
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
                {tx(
                  `+ ${lessons.length - 4} weitere Lektionen`,
                  `+ ${lessons.length - 4} more lessons`
                )}
              </Typography>
            )}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function Overview() {
  const { user } = useAuth();
  const [progress] = useProgress();
  const [query, setQuery] = useState("");
  const [level, setLevelState] = useState<CourseLevel>(loadCourseLevel);
  const synced = useUserDataVersion();
  useEffect(() => setLevelState(loadCourseLevel()), [synced]);
  const setLevel = (l: CourseLevel) => {
    setLevelState(l);
    saveCourseLevel(l);
  };
  const courses = COURSES.filter((c) => courseLevel(c) === level);
  const lessons = courses.reduce((n, c) => n + c.lessons.length, 0);
  return (
    <Box px={2} pt={2} pb={4}>
      <PageTitle title={`${APP_NAME} – ${tx("Kurse", "Courses")}`} />
      <Typography variant="h5">{tx("Kurse", "Courses")}</Typography>

      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        value={level}
        onChange={(_, v: CourseLevel | null) => v && setLevel(v)}
        aria-label={tx("Schwierigkeit", "Difficulty")}
        sx={{ mt: 1.5 }}
      >
        {COURSE_LEVELS.map((k) => (
          <ToggleButton
            key={k}
            value={k}
            data-testid={`level-${k}`}
            sx={{ fontWeight: 800 }}
          >
            {LEVEL_LABEL[k]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>

      {level === "basic" ? (
        <Typography color="text.secondary" fontSize={14} mt={1.5}>
          {tx(
            `${courses.length} Eröffnungskurse mit ${lessons} Lektionen: Du spielst deine Züge selbst, jeder Zug wird erklärt – mit Tipps, wenn du hängst.`,
            `${courses.length} opening courses with ${lessons} lessons: you play the moves yourself, every move is explained – with hints when you get stuck.`
          )}
        </Typography>
      ) : (
        <>
          <AdvancedWarning />
          {!user?.pro && <ProHint />}
        </>
      )}

      <TextField
        fullWidth
        size="small"
        placeholder={tx(
          "Eröffnung suchen, z. B. Spanisch, Najdorf, Gambit",
          "Search openings, e.g. Ruy Lopez, Najdorf, Gambit"
        )}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        sx={{ mt: 2 }}
        slotProps={{
          htmlInput: {
            "data-testid": "opening-search",
            "aria-label": tx("Eröffnung suchen", "Search openings"),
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
                  aria-label={tx("Suche löschen", "Clear search")}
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

      {!query.trim() && !courses.length && (
        <Box
          data-testid="level-empty"
          mt={3}
          p={2.5}
          borderRadius={3}
          textAlign="center"
          sx={{ backgroundColor: COLORS.surface }}
        >
          <Icon icon="mdi:school-outline" width={36} />
          <Typography fontWeight={800} mt={1}>
            {tx("Noch keine Masterclasses", "No masterclasses yet")}
          </Typography>
          <Typography fontSize={13} color="text.secondary" mt={0.5}>
            {tx(
              "Hier kommen bald komplette Eröffnungs-Masterclasses dazu.",
              "Complete opening masterclasses will be added here soon."
            )}
          </Typography>
        </Box>
      )}

      {!query.trim() &&
        GROUPS.map((g) => {
          const list = courses.filter((c) => c.side === g.side);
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
                  {tx(`${list.length} Kurse`, `${list.length} courses`)}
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
        {tx(
          "Kursinhalte (übersetzt): OpenRep (CC BY-SA 4.0), Opening Gym (MIT-Lizenz) und chess-opening-coach von Sacha Storz (MIT-Lizenz). Die übersetzten OpenRep-Kurse stehen ebenfalls unter CC BY-SA 4.0.",
          "Course content: OpenRep (CC BY-SA 4.0), Opening Gym (MIT License) and chess-opening-coach by Sacha Storz (MIT License, translated from German). Adapted OpenRep courses are also licensed under CC BY-SA 4.0."
        )}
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
        {tx("Alle Kurse", "All courses")}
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
        {solvedCount(course, progress)
          ? tx("Weiterlernen", "Continue")
          : tx("Kurs starten", "Start course")}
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
                            l.tag === "Nebenvariante" || l.tag === "Sideline"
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

/** URLs in Kommentaren anklickbar machen (Partien, Videos) */
const LinkedText = ({ text }: { text: string }) => (
  <>
    {text.split(/(https?:\/\/[^\s)\]]+)/g).map((part, i) =>
      i % 2 ? (
        <Box
          key={i}
          component="a"
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ color: COLORS.green, wordBreak: "break-all" }}
        >
          {part}
        </Box>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      )
    )}
  </>
);

/** SAN mit Bewertungszeichen aus der Studie */
const sanOf = (m: { san: string; nag?: string }) =>
  toDisplaySan(m.san) + (m.nag ?? "");

const Note = ({ title, text }: { title: string; text?: string }) => (
  <Box data-testid="opening-reply">
    <Typography fontWeight={800} fontSize={14}>
      {title}
    </Typography>
    {text && (
      <Typography fontSize={14} mt={0.25} color="text.secondary">
        <LinkedText text={text} />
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
          lesson.intro ??
          (lesson.goal ? tx("Ziel: ", "Goal: ") + lesson.goal : undefined),
      };
    const intro = lesson.moves
      .slice(0, start)
      .map((m, i) =>
        i % 2 === 0 || i === 0 ? numberedSan(i, sanOf(m)) : sanOf(m)
      )
      .join(" ");
    return {
      kind: "info",
      title: `${lesson.title}: ${intro}`,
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
        title: tx("Antwort: ", "Reply: ") + numberedSan(ply, sanOf(m)),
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
          title: tx(
            `${toDisplaySan(m.san)} ist hier nicht der Kurszug`,
            `${toDisplaySan(m.san)} is not the course move here`
          ),
          text:
            level === 1
              ? (expected.hint1 ?? tx("Versuch es noch einmal.", "Try again."))
              : level === 2
                ? (expected.hint2 ?? expected.hint1)
                : tx(
                    `Spiele ${toDisplaySan(expected.san)} – der Pfeil zeigt den Zug.`,
                    `Play ${toDisplaySan(expected.san)} – the arrow shows the move.`
                  ),
        });
        return false;
      }
      playSoundFromMove(m);
      setFeedback({
        kind: "ok",
        title: tx("Richtig: ", "Correct: ") + numberedSan(ply, sanOf(expected)),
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
      title: level >= 3 ? tx("Lösung", "Solution") : tx("Tipp", "Hint"),
      text:
        level >= 3
          ? tx(
              `Spiele ${toDisplaySan(expected.san)} – der Pfeil zeigt den Zug.`,
              `Play ${toDisplaySan(expected.san)} – the arrow shows the move.`
            )
          : level === 2
            ? (expected.hint2 ?? expected.hint1)
            : expected.hint1,
    });
  };

  // Studienpfeile zur aktuellen Stellung; am eigenen Zug erst ab dem ersten
  // Tipp, damit sie die Lösung nicht verraten
  const learnerTurn = !done && isLearnerMove(lesson, ply);
  const showStudy = !learnerTurn || hint >= 1;
  const studyArrows: Arrow[] = showStudy
    ? (lastMove?.arrows ?? [])
        .filter((a) => STUDY_COLORS[a[0]])
        .map((a) => [a.slice(1, 3), a.slice(3, 5), STUDY_COLORS[a[0]]] as Arrow)
    : [];
  const studySquares: Record<string, string> = {};
  if (showStudy)
    for (const q of lastMove?.squares ?? [])
      if (STUDY_COLORS[q[0]]) studySquares[q.slice(1, 3)] = STUDY_COLORS[q[0]];
  const arrows: Arrow[] = [
    ...studyArrows,
    ...(!done && expected && learnerTurn && hint >= 3
      ? [
          [
            expected.uci.slice(0, 2),
            expected.uci.slice(2, 4),
            CLASSIFICATION_COLORS[C.Best],
          ] as Arrow,
        ]
      : []),
  ];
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
          {tx("Beenden", "Quit")}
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
          highlights={studySquares}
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
                ? tx(
                    "🏆 Lektion fehlerfrei geschafft!",
                    "🏆 Lesson completed without mistakes!"
                  )
                : tx("✅ Lektion geschafft!", "✅ Lesson completed!")}
            </Typography>
            <Typography fontSize={14} mt={0.5}>
              {(reply ?? feedback).text && (
                <LinkedText text={(reply ?? feedback).text!} />
              )}
            </Typography>
            <Typography fontSize={13} color="text.secondary" mt={0.5}>
              {mistakes === 0
                ? tx(
                    "Alle Züge auf Anhieb richtig.",
                    "Every move right the first time."
                  )
                : tx(
                    `${mistakes} ${mistakes === 1 ? "Fehlversuch" : "Fehlversuche"} – wiederhole die Lektion, bis sie sitzt.`,
                    `${mistakes} ${mistakes === 1 ? "wrong try" : "wrong tries"} – repeat the lesson until it sticks.`
                  )}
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
                <LinkedText text={feedback.text} />
              </Typography>
            )}
            {reply && feedback.kind === "ok" && (
              <Box mt={1}>
                <Note title={reply.title} text={reply.text} />
              </Box>
            )}
            {yourTurn && feedback.kind !== "wrong" && (
              <Typography fontSize={13} color="text.secondary" mt={0.5}>
                {tx(
                  "Du bist am Zug – welcher Zug passt zum Plan?",
                  "Your move – which move fits the plan?"
                )}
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
              {tx("Nochmal", "Again")}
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
              {next ? tx("Weiter", "Next") : tx("Zum Kurs", "Back to course")}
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
            {hint >= 2
              ? tx("Lösung zeigen", "Show solution")
              : tx("Tipp", "Hint")}
          </Button>
        )}
      </Box>
    </Box>
  );
}
