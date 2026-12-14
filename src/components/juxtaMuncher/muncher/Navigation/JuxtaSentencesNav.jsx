import { useState, useEffect, useRef, useContext } from "react";
import { Button, Box, Stack, Input } from "@mui/material";
import { ArrowCircleLeft, ArrowCircleRight } from "@mui/icons-material";
import { doI18n } from "pankosmia-lib/i18n";

function JuxtaSentencesNav({
  onPrevHandler,
  onNextHandler,
  indexChangeHandler,
  sentences,
  currentChapter,
  startVerse,
  curIndex,
  endVerse,
  modified,
  i18nRef,
}) {
  // Translate a juxta key and fill its %placeholders%
  const t = (key, vars = {}) =>
    Object.entries(vars).reduce(
      (text, [name, value]) => text.replaceAll(`%${name}%`, String(value)),
      doI18n(`pages:core-contenthandler_juxta:${key}`, i18nRef?.current),
    );

  const [inputValue, setInputValue] = useState(curIndex + 1);
  // true only while the value comes from the user typing
  const typedRef = useRef(false);

  // curIndex changed (buttons, bcv, book load): just show it, don't send it back
  useEffect(() => {
    typedRef.current = false;
    setInputValue(curIndex + 1);
  }, [curIndex]);

  // User typed a number: apply it after a short pause
  useEffect(() => {
    if (!typedRef.current) return;
    const timeout = setTimeout(() => {
      typedRef.current = false;
      const num = Number(inputValue);
      if (!num) return;
      const clamped = Math.max(1, Math.min(num, sentences.length));
      // if clamped differs, correct the display
      if (clamped !== num) setInputValue(clamped);
      indexChangeHandler({ target: { value: String(clamped) } });
    }, 600);

    return () => clearTimeout(timeout);
  }, [inputValue]);

  return (
    <>
      <Button
        disabled={modified}
        onClick={onPrevHandler}
        aria-label={t("sentence_previous")}
      >
        <ArrowCircleLeft size={32} />
      </Button>
      <Stack alignItems="center">
        <Box sx={{ color: "grey", fontSize: "14px" }}>
          {t("sentence_label")}{" "}
          <Input
            type="number"
            sx={{
              width: "5ch",
              "& input": {
                textAlign: "center",
                paddingLeft: "6px",
                paddingRight: "6px",
              },
              "& input::-webkit-outer-spin-button": {
                WebkitAppearance: "none",
                margin: 0,
              },
              "& input::-webkit-inner-spin-button": {
                WebkitAppearance: "none",
                margin: 0,
              },
              "& input[type=number]": {
                MozAppearance: "textfield",
              },
            }}
            disabled={modified}
            value={inputValue}
            inputProps={{
              min: 1,
              style: { textAlign: "center" },
              "aria-label": t("sentence_label"),
            }}
            onChange={(e) => {
              typedRef.current = true;
              setInputValue(e.target.value);
            }}
          />{" "}
          {t("sentence_of", { count: sentences.length })}{" "}
          {t("sentence_reference", {
            chapter: currentChapter(),
            start: startVerse(),
            end: endVerse(),
          })}
        </Box>
      </Stack>
      <Button
        disabled={modified}
        onClick={onNextHandler}
        aria-label={t("sentence_next")}
      >
        <ArrowCircleRight size={32} />
      </Button>
    </>
  );
}

export default JuxtaSentencesNav;
