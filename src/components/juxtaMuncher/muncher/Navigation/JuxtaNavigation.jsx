import { useEffect, useRef } from "react";
import { Box } from "@mui/material";
import { enqueueSnackbar } from "notistack";
import { getJson, postEmpty } from "pankosmia-lib/http";
import { doI18n } from "pankosmia-lib/i18n";
import BookPicker from "./BookPicker";
import JuxtaSentencesNav from "./JuxtaSentencesNav";
import { getFirstChapterJuxta } from "../utils/getFirstChapterJuxta";

// Time Spa needs to load the real bcv before we decide to fall back to the first book
const FALLBACK_DELAY_MS = 800;
// Give up waiting for our own bcv move after this long (e.g. the server ignored it)
const PENDING_MOVE_TIMEOUT_MS = 3000;

// First "chapter:verse" of a sentence (skips empty sources)
const firstCvOf = (sentence) => {
  for (const chunk of sentence?.chunks ?? []) {
    for (const source of chunk?.source ?? []) {
      if (source?.cv) return source.cv;
    }
  }
  return null;
};

const sentenceHasCv = (sentence, cv) =>
  !!sentence?.chunks?.some((c) => c.source?.some((s) => s?.cv === cv));

// Sentence containing chapter:verse; else the first sentence after it; else -1
const findSentenceIndex = (sentences, chapter, verse) => {
  const ch = Number(chapter);
  const v = Number(verse);
  const exact = sentences.findIndex((s) => sentenceHasCv(s, `${ch}:${v}`));
  if (exact >= 0) return exact;
  return sentences.findIndex((s) =>
    s?.chunks?.some((c) =>
      c.source?.some((src) => {
        if (!src?.cv) return false;
        const [sc, sv] = src.cv.split(":").map(Number);
        return sc > ch || (sc === ch && sv >= v);
      }),
    ),
  );
};

export default function JuxtaNavigation({
  metadata,
  modified,
  currentBookCode,
  setCurrentBookCode,
  curIndex,
  setCurIndex,
  sentences,
  systemBcv, // recommended: state, re-renders when the bcv changes
  bcvRef,
  debugRef,
  i18nRef,
  currentProjectRef,
}) {
  const localPath = metadata?.local_path;
  const bookCodes = Array.isArray(metadata?.book_codes)
    ? metadata.book_codes
    : null;
  const bookCodesKey = bookCodes ? bookCodes.join(",") : "";

  // Prefer systemBcv (state); bcvRef is only a fallback for older consumers
  const bcv = systemBcv ?? bcvRef?.current;
  const bcvBookCode = bcv?.bookCode;
  const bcvChapter = bcv?.chapterNum;
  const bcvVerse = bcv?.verseNum;

  // Latest values, readable from timers/effects without re-running them
  const bcvBookCodeRef = useRef(bcvBookCode);
  bcvBookCodeRef.current = bcvBookCode;
  const curIndexRef = useRef(curIndex);
  curIndexRef.current = curIndex;

  // Which book the current `sentences` belong to: right after a book change, `sentences`
  // still holds the previous book until the editor has loaded the new one
  const lastSentencesRef = useRef(sentences);
  const sentencesBookRef = useRef(null);
  if (sentences !== lastSentencesRef.current) {
    lastSentencesRef.current = sentences;
    sentencesBookRef.current = currentBookCode;
  }

  // Bcv move we sent ourselves and are waiting for (so we don't jump back meanwhile)
  const pendingMoveRef = useRef(null);

  // Avoid repeating the same switch / the same error on re-renders
  const lastSwitchKeyRef = useRef(null);
  const lastErrorKeyRef = useRef(null);

  // --- User -> bcv: only real user actions move the bcv ---
  const goToSentence = (index) => {
    if (index < 0 || index >= sentences.length || index === curIndex) return;
    setCurIndex(index);

    const cv = firstCvOf(sentences[index]);
    if (!currentBookCode || !cv) return;
    const [chapter, verse] = cv.split(":");

    const move = { book: currentBookCode, cv };
    pendingMoveRef.current = move;
    setTimeout(() => {
      if (pendingMoveRef.current === move) pendingMoveRef.current = null;
    }, PENDING_MOVE_TIMEOUT_MS);

    postEmpty(
      `/api/navigation/bcv/${currentBookCode}/${chapter}/${verse}`,
      debugRef.current,
    )
      .then((response) => {
        if (!response?.ok && pendingMoveRef.current === move) {
          pendingMoveRef.current = null;
        }
      })
      .catch(() => {
        if (pendingMoveRef.current === move) pendingMoveRef.current = null;
      });
  };

  const onPrevHandler = () => goToSentence(curIndex - 1);

  const onNextHandler = () => goToSentence(curIndex + 1);

  const indexChangeHandler = (e) => {
    const index = parseInt(e.target.value);
    if (index > 0 && index <= sentences.length) {
      goToSentence(index - 1);
    }
  };

  const firstSource = () => {
    if (
      !sentences.length ||
      !sentences[curIndex]?.chunks[0]?.source.length ||
      sentences[curIndex].chunks[0]?.source[0] === null
    ) {
      return null;
    }
    return sentences[curIndex].chunks[0]?.source[0];
  };

  const lastSource = () => {
    if (
      !sentences.length ||
      !sentences[curIndex]?.chunks.slice(-1)[0]?.source.length ||
      sentences[curIndex].chunks.slice(-1)[0]?.source[0] === null
    ) {
      return null;
    }
    return sentences[curIndex].chunks.slice(-1)[0]?.source.slice(-1)[0];
  };

  const currentChapter = () => firstSource()?.cv.split(":")[0] ?? 0;
  const startVerse = () => firstSource()?.cv.split(":")[1] ?? 0;
  const endVerse = () => lastSource()?.cv.split(":")[1] ?? 0;

  // --- Bcv -> sentence: go to the sentence of the bcv (on load, and when the bcv moves elsewhere) ---
  useEffect(() => {
    if (!sentences.length || !currentBookCode) return;
    // `sentences` still belong to the previous book: wait for the new ones
    if (sentencesBookRef.current !== currentBookCode) return;
    // Bcv on another book: the book switch below handles it
    if (bcvBookCode !== currentBookCode || !bcvChapter || !bcvVerse) return;

    const cv = `${bcvChapter}:${bcvVerse}`;

    // We moved the bcv ourselves: ignore older bcv values until ours arrives
    const pending = pendingMoveRef.current;
    if (pending) {
      if (pending.book === bcvBookCode && pending.cv === cv) {
        pendingMoveRef.current = null;
      } else {
        return;
      }
    }

    if (sentenceHasCv(sentences[curIndexRef.current], cv)) return; // already there
    const index = findSentenceIndex(sentences, bcvChapter, bcvVerse);
    if (index >= 0 && index !== curIndexRef.current) {
      setCurIndex(index);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sentences, currentBookCode, bcvBookCode, bcvChapter, bcvVerse]);

  // Pick the book:
  //   bcv empty                     -> first book of the project
  //   bcv book in the project       -> that book
  //   bcv book NOT in the project   -> first book of the project (+ info message)
  useEffect(() => {
    if (!localPath) return;
    let cancelled = false;

    const hasList = !!bookCodes && bookCodes.length > 0;
    const isValid = (book) => !!book && (!hasList || bookCodes.includes(book));

    // --- bcv empty, or not in this project: go to the first book ---
    if (!isValid(bcvBookCode)) {
      if (!hasList) return; // no list: we can't know which book is first

      const firstBook = bookCodes[0];
      // Wait: on startup the bcv is often empty only until Spa has loaded it
      const timer = setTimeout(async () => {
        const latestBook = bcvBookCodeRef.current;
        if (cancelled || isValid(latestBook)) return; // a valid bcv arrived meanwhile

        const switchKey = `${localPath}:${latestBook ?? "empty"}->${firstBook}`;
        if (lastSwitchKeyRef.current === switchKey) return; // already switching
        lastSwitchKeyRef.current = switchKey;

        // Only tell the user when they were on a book that this project doesn't have
        if (latestBook) {
          enqueueSnackbar(
            doI18n(
              "pages:core-contenthandler_juxta:book_not_in_project",
              i18nRef.current,
            )
              .replace("%previous%", latestBook)
              .replace("%next%", firstBook),
            { variant: "info" },
          );
        }

        // Spa updates systemBcv/bcvRef -> this effect runs again and loads firstBook
        await postEmpty(
          `/api/navigation/bcv/${firstBook}/1/1`,
          debugRef.current,
        );
      }, FALLBACK_DELAY_MS);

      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    // --- bcv book is in the project ---
    if (bcvBookCode === currentBookCode) return; // already loaded

    (async () => {
      const jsonResponse = await getJson(
        `/api/burrito/ingredient/raw/${localPath}?ipath=${bcvBookCode}.json`,
        debugRef.current,
      );
      // A newer book/project was requested meanwhile: ignore this answer
      if (cancelled) return;

      if (jsonResponse.ok) {
        lastErrorKeyRef.current = null;
        lastSwitchKeyRef.current = null;
        setCurrentBookCode(bcvBookCode);
      } else {
        const errorKey = `${localPath}/${bcvBookCode}`;
        if (lastErrorKeyRef.current !== errorKey) {
          lastErrorKeyRef.current = errorKey;
          enqueueSnackbar(
            `${doI18n("pages:core-contenthandler_juxta:error", i18nRef.current)}: ${jsonResponse.error?.reason ?? ""} ${jsonResponse.status}`,
            { variant: "error" },
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bcvBookCode, localPath, bookCodesKey, currentBookCode]);

  return (
    <Box sx={{ display: "flex", backgroundColor: "white" }} gap={1}>
      <BookPicker
        disable={modified}
        bookCodes={bookCodes}
        systemBcv={systemBcv}
        setFirstChapter={getFirstChapterJuxta}
        bcvRef={bcvRef}
        debugRef={debugRef}
        i18nRef={i18nRef}
        currentProjectRef={currentProjectRef}
      />
      <JuxtaSentencesNav
        onPrevHandler={onPrevHandler}
        onNextHandler={onNextHandler}
        indexChangeHandler={indexChangeHandler}
        sentences={sentences}
        currentChapter={currentChapter}
        startVerse={startVerse}
        curIndex={curIndex}
        endVerse={endVerse}
        modified={modified}
        i18nRef={i18nRef}
      />
    </Box>
  );
}
