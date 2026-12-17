/**
 * Whether the app's own PDF writer can print every character. That writer uses
 * the two standard PDF faces, which carry Latin-1 only, so anything else comes
 * out as a question mark. A payslip with such a value is printed from the
 * browser instead, where the system fonts draw it.
 */
export function printsAsPdf(values: Array<string | null | undefined>) {
  return values.every((value) =>
    [...(value ?? '')].every((character) => {
      const code = character.codePointAt(0) ?? 0;
      return code >= 32 && code <= 255;
    }),
  );
}
