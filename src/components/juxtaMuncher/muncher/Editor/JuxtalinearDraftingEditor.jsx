import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { getJson } from "pankosmia-lib/http";
import { Box, CircularProgress } from "@mui/material";
import md5sum from "md5";
import JuxtaEditorTools from "../Navigation/JuxtaEditorTools";
import JuxtaEditable from "./EditorTools/JuxtaEditable";
import saveJuxtaSentences from "./saveJuxtaSentences";
import { enqueueSnackbar } from "notistack";
import { doI18n } from "pankosmia-lib/i18n";

// Only local projects can be written to
const isLocalProject = (localPath) =>
  !!localPath && localPath.startsWith("_local_/_local_");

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

/**
 * Ref API (optional):
 *   ref.current.save()         -> Promise<boolean>
 *   ref.current.getSentences() -> current sentences of the loaded book
 *   ref.current.isModified()   -> boolean (current sentence differs from saved)
 *   ref.current.canSave()      -> boolean (project is writable)
 *
 * Optional props:
 *   showSaveButton   (default true)  render the built-in save button
 *   onModifiedChange (bool) => void  called when the saved/modified state flips
 *   setModified      (bool) => void  kept for backward compatibility, same as onModifiedChange
 */
const JuxtaDraftingEditor = forwardRef(function JuxtaDraftingEditor(
  {
    metadata,
    setModified,
    navigation,
    bcvRef,
    debugRef,
    i18nRef,
    currentProjectRef,
    navigationEnable = true,
    showSaveButton = true,
    onModifiedChange,
  },
  ref,
) {
  const { currentBookCode, curIndex, setCurIndex, sentences, setSentences } =
    navigation;

  // Hash of the current sentence as saved, tagged with its index
  // (avoids a "modified" flash while curIndex changes)
  const [savedHash, setSavedHash] = useState({ index: null, hash: null });
  const [ingredient, setIngredient] = useState(null);
  // true while waiting for a valid book or while it loads
  const [loadingBook, setLoadingBook] = useState(true);

  const [fileName, setFileName] = useState("");
  const [originText, setOriginText] = useState([]);
  const [itemArrays, setItemArrays] = useState([]);
  const [textDir, setTextDir] = useState(
    metadata?.script_direction
      ? metadata.script_direction.toLowerCase()
      : undefined,
  );

  // Where the loaded sentences come from (used for saving)
  const loadedSourceRef = useRef(null);
  // Always the latest values, so save() never uses a stale closure
  const sentencesRef = useRef(sentences);
  sentencesRef.current = sentences;
  const curIndexRef = useRef(curIndex);
  curIndexRef.current = curIndex;
  const savingRef = useRef(false);
  const editorContainerRef = useRef(null);

  const canSave = isLocalProject(metadata?.local_path);

  const isModified = useMemo(() => {
    if (savedHash.index !== curIndex || !sentences[curIndex]) return false;
    return md5sum(JSON.stringify(sentences[curIndex])) !== savedHash.hash;
  }, [sentences, curIndex, savedHash]);
  const isModifiedRef = useRef(isModified);
  isModifiedRef.current = isModified;

  // Keep the latest callbacks without re-running effects
  const setModifiedRef = useRef(setModified);
  setModifiedRef.current = setModified;
  const onModifiedChangeRef = useRef(onModifiedChange);
  onModifiedChangeRef.current = onModifiedChange;

  // Notify the consumer when the saved/modified state flips
  useEffect(() => {
    setModifiedRef.current?.(isModified);
    onModifiedChangeRef.current?.(isModified);
  }, [isModified]);

  // Set up 'are you sure you want to leave page' for Electron
  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.setCanClose(!isModified);
    }
  }, [isModified]);

  // On unmount: nothing left to protect
  useEffect(
    () => () => {
      window.electronAPI?.setCanClose(true);
      setModifiedRef.current?.(false);
      onModifiedChangeRef.current?.(false);
    },
    [],
  );

  const remakeSentences = (stcs) =>
    stcs.map((stc) => {
      const counts = {};
      const chunks = stc.chunks
        .filter((c) => c.source[0])
        .map((chunk) => ({
          source: chunk.source.map((src) => {
            counts[src.content] = counts[src.content] || 0;
            const index = counts[src.content]++;
            return { ...src, index };
          }),
          gloss: chunk.gloss,
        }));

      return {
        originalSource: stc.originalSource,
        chunks,
        sourceString: stc.sourceString,
      };
    });

  // New current sentence: it becomes the reference for "modified"
  useEffect(() => {
    if (sentences[curIndex]) {
      setSavedHash({
        index: curIndex,
        hash: md5sum(JSON.stringify(sentences[curIndex])),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curIndex]);

  const setGlobalItemArrays = (index, itemArr) => {
    setItemArrays((prev) => {
      const next = [...prev];
      next[index] = itemArr;
      return next;
    });
  };

  const setGlobalSentences = (index, sentence) => {
    setSentences((prev) => {
      const next = [...prev];
      next[index] = sentence;
      return next;
    });
  };

  useEffect(() => {
    if (sentences.length && sentences[curIndex]) {
      setGlobalItemArrays(curIndex, getItems());
    }
  }, [sentences, curIndex]);

  const getItems = () => getItemsFrom(sentences, curIndex);
  const getItemsFrom = (stcs, index) =>
    stcs[index].chunks
      .map(({ source, gloss }, i) => ({
        chunk: source.filter(Boolean).map((s, n) => ({
          id: `item-${i * 1000 + n}`,
          content: s.content,
          index: s.index,
        })),
        gloss,
      }))
      .filter((c) => c.chunk.length);

  useEffect(() => {
    if (!ingredient) return;

    const openJsonHandler = async () => {
      const stcs = ingredient;
      const sentencesInit = remakeSentences(stcs);
      setFileName("ici");
      setCurIndex(0);
      setSentences(sentencesInit);
      setOriginText(stcs.map((s) => s.sourceString));
      setItemArrays(stcs.length ? [getItemsFrom(stcs, 0)] : []);
      setSavedHash(
        sentencesInit[0]
          ? { index: 0, hash: md5sum(JSON.stringify(sentencesInit[0])) }
          : { index: null, hash: null },
      );
    };

    openJsonHandler();
  }, [ingredient]);

  const sbScriptDir = metadata?.script_direction
    ? metadata.script_direction.toLowerCase()
    : undefined;
  const sbScriptDirSet = sbScriptDir === "ltr" || sbScriptDir === "rtl";

  const bookCodes = Array.isArray(metadata?.book_codes)
    ? metadata.book_codes
    : null;
  // currentBookCode can be a leftover from another project (the provider survives project changes)
  const bookInProject = !bookCodes || bookCodes.includes(currentBookCode);

  // Get whole book content
  useEffect(() => {
    if (!currentBookCode || !bookInProject) {
      // Waiting for the navigation to pick a valid book: keep the spinner
      setLoadingBook(true);
      return;
    }
    let cancelled = false;
    setLoadingBook(true);

    const getAllData = async () => {
      setCurIndex(0);
      const ingredientLink = `/api/burrito/ingredient/raw/${metadata.local_path}?ipath=${currentBookCode}.json`;
      const response = await getJson(ingredientLink, debugRef.current);
      // The user navigated to another book while this one was loading
      if (cancelled) return;
      if (response.ok) {
        loadedSourceRef.current = {
          localPath: metadata.local_path,
          bookCode: currentBookCode,
        };
        setIngredient(response.json);
      } else {
        // Nothing valid loaded: never let a save overwrite the file with []
        loadedSourceRef.current = null;
        enqueueSnackbar(
          `${doI18n("pages:core-contenthandler_juxta:error", i18nRef.current)}: ${response.error?.reason}`,
          { variant: "error" },
        );
        setIngredient([]);
      }
      setLoadingBook(false);
    };

    getAllData();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBookCode, metadata?.local_path, bookInProject]);

  // Make sure the edit being typed has reached the sentences before reading them
  const flushPendingEdits = useCallback(async () => {
    const active = document.activeElement;
    if (active && editorContainerRef.current?.contains(active)) {
      active.blur();
    }
    await new Promise((resolve) =>
      requestAnimationFrame(() => setTimeout(resolve, 0)),
    );
  }, []);

  const save = useCallback(async () => {
    if (savingRef.current) return false;
    savingRef.current = true;
    try {
      await flushPendingEdits();

      const source = loadedSourceRef.current;
      const stcs = sentencesRef.current;
      const index = curIndexRef.current;
      if (!source || !isLocalProject(source.localPath) || !stcs.length) {
        return false;
      }

      const response = await saveJuxtaSentences({
        localPath: source.localPath,
        bookCode: source.bookCode,
        sentences: stcs,
        debug: debugRef.current,
      });

      if (response.ok) {
        enqueueSnackbar(
          `${doI18n("pages:core-contenthandler_juxta:saved", i18nRef.current)}`,
          { variant: "success" },
        );
        // Only mark as saved if the same book and sentence are still current
        if (
          loadedSourceRef.current === source &&
          curIndexRef.current === index &&
          stcs[index]
        ) {
          setSavedHash({
            index,
            hash: md5sum(JSON.stringify(stcs[index])),
          });
        }
        return true;
      }

      enqueueSnackbar(
        `${doI18n("pages:core-local-workspace:save_error", i18nRef.current)}: ${response.error?.reason ?? ""} ${response.status}`,
        { variant: "error" },
      );
      return false;
    } catch (err) {
      enqueueSnackbar(
        `${doI18n("pages:core-local-workspace:save_error", i18nRef.current)}: ${err}`,
        { variant: "error" },
      );
      return false;
    } finally {
      savingRef.current = false;
    }
  }, [debugRef, i18nRef, flushPendingEdits]);

  useImperativeHandle(
    ref,
    () => ({
      save,
      getSentences: () => sentencesRef.current,
      isModified: () => isModifiedRef.current,
      canSave: () => isLocalProject(loadedSourceRef.current?.localPath),
    }),
    [save],
  );

  return (
    <>
      {navigationEnable && (
        <JuxtaEditorTools
          metadata={metadata}
          isModified={isModified}
          onSave={save}
          canSave={canSave}
          showSaveButton={showSaveButton}
          navigation={navigation}
          bcvRef={bcvRef}
          debugRef={debugRef}
          i18nRef={i18nRef}
          currentProjectRef={currentProjectRef}
        />
      )}
      {/** If SB does not specify direction then it is set here, otherwise it has already been set per SB in WorkspaceCard */}
      <Box ref={editorContainerRef} dir={!sbScriptDirSet ? textDir : undefined}>
        {ingredient && !loadingBook ? (
          <JuxtaEditable
            metadata={metadata}
            ingredient={ingredient}
            setGlobalSentences={setGlobalSentences}
            setGlobalItemArrays={setGlobalItemArrays}
            curIndex={curIndex}
            sentences={sentences}
            itemArrays={itemArrays}
            originText={originText}
            remakeSentences={remakeSentences}
            debugRef={debugRef}
            currentBookCode={currentBookCode}
          />
        ) : (
          <LoadingBox />
        )}
      </Box>
    </>
  );
});

export default JuxtaDraftingEditor;
