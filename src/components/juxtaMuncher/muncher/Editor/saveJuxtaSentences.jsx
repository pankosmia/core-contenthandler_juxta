import { postJson } from "pankosmia-lib/http";

/**
 * Writes the juxta sentences to the burrito.
 * Pure helper: no React, no snackbar. Returns the http response.
 */
export default async function saveJuxtaSentences({
  localPath,
  bookCode,
  sentences,
  debug,
}) {
  const payload = { payload: JSON.stringify(sentences, null, 2) };
  return postJson(
    `/api/burrito/ingredient/raw/${localPath}?ipath=${bookCode}.json`,
    JSON.stringify(payload),
    debug,
  );
}
