import { z } from 'zod'

// Validation asks "is this input acceptable?" (Zod: too long? wrong type?).
// Sanitizing CLEANS input that is acceptable in shape but hostile or sloppy in content.
// We do it on the server, once, before anything is stored, because the browser is
// not ours to trust: anyone can skip our forms and send requests directly.
//
// What we remove, and why:
//  - NUL and other control characters: Postgres refuses NUL ("\u0000") in text, which
//    would turn a harmless request into a 500 error. The rest are invisible junk.
//  - Zero-width spaces and the bidi OVERRIDE characters: they let someone fake a
//    title that reads one way and is another, or hide text. We keep the harmless
//    ones real languages need: the zero-width joiner (emoji families like 👨‍👩‍👧)
//    and non-joiner, and the left/right marks (Arabic and Persian text).
//  - Unicode normalization (NFC): "é" can be one character or "e" plus an accent.
//    They look identical, so we store one form and equality works.
//
// What we do NOT do: strip "<script>" or HTML. That would mangle honest posts about
// code ("use <div> not <span>"). The defence against XSS is on OUTPUT: React escapes
// everything it renders. We never inject stored text as HTML, and never will.
// And we never touch passwords: changing one would silently change what it is.

const REMOVED_INVISIBLES = new Set([
  0x200b, // zero-width space
  0x2060, // word joiner
  0xfeff, // byte-order mark / zero-width no-break space
  ...[0x202a, 0x202b, 0x202c, 0x202d, 0x202e], // bidi embeddings and overrides
  ...[0x2066, 0x2067, 0x2068, 0x2069], // bidi isolates
])

function stripUnsafe(text: string): string {
  let out = ''
  for (const ch of text.normalize('NFC')) {
    const code = ch.codePointAt(0)!
    const isControl = code < 0x20 || (code >= 0x7f && code <= 0x9f)
    // Tab, line feed and carriage return are real whitespace: keep them for now
    if (isControl && code !== 0x09 && code !== 0x0a && code !== 0x0d) continue
    if (REMOVED_INVISIBLES.has(code)) continue
    out += ch
  }
  return out
}

// For titles and names: one line. Any run of spaces, tabs or line breaks becomes one space.
export function cleanLine(text: string): string {
  return stripUnsafe(text).replace(/\s+/g, ' ').trim()
}

// For post and comment bodies: keep paragraphs, tidy the rest.
export function cleanBlock(text: string): string {
  return stripUnsafe(text)
    .replace(/\r\n?/g, '\n') // Windows and old Mac line endings -> "\n"
    .replace(/[ \t]+\n/g, '\n') // trailing spaces on a line
    .replace(/\n{3,}/g, '\n\n') // at most one blank line in a row
    .trim()
}

// Zod building blocks: clean first, THEN check length, so what we measure is what we store.
// Usage:  singleLine().pipe(z.string().min(1).max(300))
export const singleLine = () => z.string().transform(cleanLine)
export const multiLine = () => z.string().transform(cleanBlock)
