/**
 * How long a downloaded file keeps its object URL. The browser reads the blob
 * asynchronously after the click, so revoking in the same tick can cut the
 * transfer short and leave a truncated file on disk - a PDF that opens with
 * only its first page's top drawn. A minute is far longer than a download of
 * anything this app produces needs, and the URL is freed after that.
 */
const REVOKE_AFTER_MS = 60_000;

/** Hands a downloaded file to the browser without a page navigation. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");

  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  window.document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}
