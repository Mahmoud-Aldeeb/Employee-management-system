export interface MultipartPart {
  name: string;
  filename?: string;
  contentType?: string;
  value: string;
}

function boundaryOf(contentType: string) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  return match ? (match[1] ?? match[2] ?? '').trim() : null;
}

/**
 * Reads the parts of a multipart/form-data request the way the server receives them.
 *
 * `request.formData()` cannot be used for this. It parses inside undici, which on
 * Node 24 builds each file part with the global `File` and asserts the result is one
 * of its own File instances. The jsdom test environment supplies its own `File`, so
 * that assertion throws, MSW turns the handler exception into a 500, and the handler
 * sees an empty form. Node 22 had no such check, which is why the same test passed
 * there. Splitting the serialized body keeps the test independent of that difference.
 */
export async function multipartParts(request: Request): Promise<MultipartPart[]> {
  const boundary = boundaryOf(request.headers.get('content-type') ?? '');
  if (!boundary) throw new Error('The request body is not multipart/form-data');

  const body = await request.text();
  const parts: MultipartPart[] = [];

  for (const chunk of body.split(`--${boundary}`)) {
    const section = chunk.replace(/^\r\n/, '');
    // The preamble and the closing delimiter are not parts.
    if (section.length === 0 || section.startsWith('--')) continue;

    const separator = section.indexOf('\r\n\r\n');
    if (separator === -1) continue;

    const headers = section.slice(0, separator);
    const name = /name="([^"]*)"/i.exec(headers)?.[1];
    if (!name) continue;

    parts.push({
      name,
      filename: /filename="([^"]*)"/i.exec(headers)?.[1],
      contentType: /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim(),
      value: section.slice(separator + 4).replace(/\r\n$/, ''),
    });
  }

  return parts;
}
