import React, { useState, useContext, useEffect } from "react";
import { Box, MenuItem, TextField } from "@mui/material";
import { getJson } from "pankosmia-lib/http";
import { doI18n } from "pankosmia-lib/i18n";
import {
  bcvContext as BcvContext,
  i18nContext as I18nContext,
  currentProjectContext as CurrentProjectContext,
  debugContext as DebugContext,
} from "pankosmia-rcl";
import { enqueueSnackbar } from "notistack";

/**
 * Shows the bcv's book and lets the user pick another one.
 * It never changes the book by itself: the default book is decided by the navigation.
 *
 * bookCodes (optional): the project's books, if the parent already has them (metadata.book_codes).
 * Without it, they are fetched from the current project's metadata.
 */
function BookPicker({ setFirstChapter, disable = false, bookCodes }) {
  const { bcvRef, systemBcv } = useContext(BcvContext);
  const { debugRef } = useContext(DebugContext);
  const { i18nRef } = useContext(I18nContext);
  const { currentProjectRef } = useContext(CurrentProjectContext);
  const [fetchedBooks, setFetchedBooks] = useState([]);

  const contentBooks = Array.isArray(bookCodes) ? bookCodes : fetchedBooks;
  // systemBcv is state (re-renders when the bcv changes); bcvRef is the fallback
  const currentBook = systemBcv?.bookCode ?? bcvRef.current?.bookCode ?? "";

  useEffect(() => {
    if (Array.isArray(bookCodes)) return; // already given by the parent
    let cancelled = false;

    const getProjectBooks = async () => {
      if (!currentProjectRef.current) return;
      const projectPath = `${currentProjectRef.current.source}/${currentProjectRef.current.organization}/${currentProjectRef.current.project}`;
      const fullMetadataResponse = await getJson(
        `/api/burrito/metadata/summary/${projectPath}`,
        debugRef.current,
      );
      if (cancelled) return;
      if (fullMetadataResponse.ok) {
        // Only the list: choosing a default book is the navigation's job
        setFetchedBooks(fullMetadataResponse.json.book_codes ?? []);
      } else {
        enqueueSnackbar(
          `${doI18n("pages:core-contenthandler_juxta:error", i18nRef.current)}: ${fullMetadataResponse.error?.reason ?? ""} ${fullMetadataResponse.status}`,
          { variant: "error" },
        );
      }
    };

    getProjectBooks();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProjectRef.current, bookCodes]);

  // Only a real user choice moves the bcv
  const handleChange = (event) => {
    const book = event.target.value;
    if (!book || book === currentBook) return;
    setFirstChapter(currentProjectRef.current, debugRef.current, book, i18nRef);
  };

  return (
    <Box sx={{ justifyContent: "space-between" }}>
      <div>
        <TextField
          disabled={disable}
          label={`${doI18n("pages:core-local-workspace:book", i18nRef.current)}`}
          fullWidth
          id="book-button"
          size="small"
          select
          // "" while the bcv's book isn't in the list (avoids MUI's out-of-range warning)
          value={contentBooks.includes(currentBook) ? currentBook : ""}
          onChange={handleChange}
        >
          {contentBooks.map((b) => (
            <MenuItem
              sx={{ maxHeight: "3rem", height: "2rem" }}
              value={b}
              key={b}
            >
              {doI18n(`scripture:books:${b}`, i18nRef.current)}
            </MenuItem>
          ))}
        </TextField>
      </div>
    </Box>
  );
}

export default BookPicker;
