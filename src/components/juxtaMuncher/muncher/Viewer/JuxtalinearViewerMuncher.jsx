import { useEffect, useState } from "react";
import {
  Box,
  CircularProgress,
  Grid,
  Popover,
  Stack,
  Typography,
} from "@mui/material";
import { getJson } from "pankosmia-lib/http";
import { doI18n } from "pankosmia-lib/i18n";
import Juxta2Verbs from "./ViewerTools/juxta2verbs";
import { enqueueSnackbar } from "notistack";

// How long to wait for the navigation to switch to a valid book before saying "no juxta"
const WAITING_GRACE_MS = 1500;

function LoadingBox() {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        width: "100%",
        minHeight: "150px",
      }}
    >
      <CircularProgress size={40} />
    </Box>
  );
}

function JuxtalinearViewerMuncher({
  metadata,
  Navigation,
  showNavigation,
  systemBcv, // optional but recommended: state, re-renders when the bcv changes
  bcvRef,
  debugRef,
  i18nRef,
  snippetRef,
}) {
  const [ingredient, setIngredient] = useState([]);
  // "loading" | "waiting" (book not in project yet) | "ready" | "empty"
  const [status, setStatus] = useState("loading");

  const [anchorEl, setAnchorEl] = useState(null);
  const [selectedWordJuxta, setSelectedWordJuxta] = useState(null);
  const [selectedMorph, setSelectedMorph] = useState([]);

  // Prefer systemBcv (state); bcvRef is only a fallback for older consumers
  const bcv = systemBcv ?? bcvRef?.current;
  const bookCode = bcv?.bookCode;
  const localPath = metadata?.local_path;
  const bookCodes = Array.isArray(metadata?.book_codes)
    ? metadata.book_codes
    : null;
  // The bcv is global: it can point to a book this project doesn't have
  const bookInProject =
    !!bookCode && (!bookCodes || bookCodes.includes(bookCode));

  useEffect(() => {
    if (!localPath || !bookInProject) {
      // Usually transient: the navigation is about to switch to a valid book
      setIngredient([]);
      setStatus("waiting");
      return;
    }
    let cancelled = false;
    setStatus("loading");

    const getAllData = async () => {
      const ingredientLink = `/api/burrito/ingredient/raw/${localPath}?ipath=${bookCode}.json`;
      const response = await getJson(ingredientLink, debugRef.current);
      // Another book/project was requested meanwhile: ignore this answer
      if (cancelled) return;
      if (response.ok) {
        setIngredient(response.json);
        setStatus(response.json?.length ? "ready" : "empty");
      } else {
        enqueueSnackbar(
          `${doI18n("pages:core-contenthandler_juxta:error", i18nRef.current)}: ${response.error?.reason ?? ""} ${response.status}`,
          { variant: "error" },
        );
        setIngredient([]);
        setStatus("empty");
      }
    };

    getAllData();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localPath, bookCode, bookInProject]);

  // Still no valid book after the grace period: really nothing to show
  useEffect(() => {
    if (status !== "waiting") return;
    const timer = setTimeout(() => setStatus("empty"), WAITING_GRACE_MS);
    return () => clearTimeout(timer);
  }, [status]);

  const endVerseNum = bcv?.endVerseNum ?? bcv?.verseNum;

  const sentencesForVerse = bcv
    ? ingredient.filter((i) =>
        i.chunks.some((c) =>
          c.source.some((s) => {
            const [cvChapter, cvVerse] = s.cv.split(":").map(Number);
            return (
              cvChapter === bcv.chapterNum &&
              cvVerse >= bcv.verseNum &&
              cvVerse <= endVerseNum
            );
          }),
        ),
      )
    : [];

  const versesInSentence = sentencesForVerse
    .map((sfv) =>
      sfv.chunks
        .map((c) => c.source.map((src) => src.cv))
        .reduce((a, b) => [...a, ...b], []),
    )
    .reduce((a, b) => [...a, ...b], []);

  const uniqueVersesInSentence = [...new Set(versesInSentence)];

  const sentencesForVerses = ingredient.filter((i) =>
    i.chunks.some((c) =>
      c.source.some((s) => uniqueVersesInSentence.includes(s.cv)),
    ),
  );

  const sentencePrintRef = uniqueVersesInSentence.length
    ? `${uniqueVersesInSentence[0]}${uniqueVersesInSentence.length > 1 ? `-${uniqueVersesInSentence[uniqueVersesInSentence.length - 1].split(":")[1]}` : ""}`
    : "";

  const snippetWords = snippetRef?.current
    ? snippetRef.current.trim().split(/\s+/)
    : [];

  if (status === "loading" || status === "waiting") {
    return (
      <Stack sx={{ p: 1, alignItems: "center" }}>
        <LoadingBox />
      </Stack>
    );
  }

  if (status === "empty") {
    return (
      <Stack sx={{ p: 1, alignItems: "center" }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            width: "100%",
            minHeight: "150px",
          }}
        >
          {`${doI18n("pages:core-local-workspace:no_juxta", i18nRef.current)}`}
        </Box>
      </Stack>
    );
  }

  return (
    <Stack sx={{ p: 1, alignItems: "center" }}>
      {/* {showNavigation && <Navigation/>} */}
      <h5>{`(${bookCode ?? ""} ${sentencePrintRef})`}</h5>
      <div>
        <Grid container>
          {sentencesForVerses.map((s, id) => (
            <Grid
              key={id}
              container
              size={12}
              spacing={0}
              sx={{ marginBottom: 1 }}
              display="flex"
            >
              {s.chunks.map((c, id2) => (
                <>
                  <Grid
                    key={id2}
                    size={6}
                    spacing={0}
                    sx={{ p: 0, m: 0 }}
                    justifyContent="flex-end"
                    alignItems="flex-end"
                  >
                    <Box
                      key={`${id}${id2}`}
                      sx={{
                        display: "flex",
                        justifyContent: "flex-end",
                        alignContent: "flex-end",
                        alignItems: "flex-end",
                        fontSize: "small",
                        pr: 1,
                        textAlign: "right",
                      }}
                    >
                      {c.source.map((s, idx) => {
                        const popoverId = `${s.content}-${idx}`;
                        const isHighlighted = snippetWords.includes(s.content);
                        return (
                          <>
                            <Typography
                              key={idx}
                              sx={{
                                paddingRight: 1,
                                mb: 0,
                                cursor: "pointer",
                                backgroundColor: isHighlighted
                                  ? "#FFD700"
                                  : "transparent",
                                borderRadius: isHighlighted ? "2px" : 0,
                              }}
                              onClick={(event) => {
                                setAnchorEl(event.currentTarget);
                                setSelectedWordJuxta(popoverId);
                                setSelectedMorph(s.morph);
                              }}
                            >
                              {s.content}
                            </Typography>
                            <Popover
                              open={selectedWordJuxta === popoverId}
                              anchorEl={anchorEl}
                              onClose={() => {
                                setSelectedWordJuxta(null);
                                setAnchorEl(null);
                              }}
                              anchorOrigin={{
                                vertical: "bottom",
                                horizontal: "left",
                              }}
                            >
                              <Juxta2Verbs
                                i18nRef={i18nRef}
                                debugRef={debugRef}
                                morphArray={selectedMorph}
                                lemma={s.lemma}
                              />
                            </Popover>
                          </>
                        );
                      })}
                    </Box>
                  </Grid>
                  <Grid
                    size={6}
                    sx={{ fontSize: "small", pl: 1, m: 0 }}
                    spacing={0}
                  >
                    {c.gloss}
                  </Grid>
                </>
              ))}
            </Grid>
          ))}
        </Grid>
      </div>
    </Stack>
  );
}

export default JuxtalinearViewerMuncher;
