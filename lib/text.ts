const HAUSA_LETTERS: Record<string, string> = {
  ɓ: "b",
  Ɓ: "B",
  ɗ: "d",
  Ɗ: "D",
  ƙ: "k",
  Ƙ: "K",
  ƴ: "y",
  Ƴ: "Y",
};

/** The closest unaccented letter, e.g. ọ to o and ɓ to b. */
export function plainLetter(char: string): string {
  return HAUSA_LETTERS[char] ?? char.normalize("NFD")[0];
}

/** Some browsers discard a download name with unusual letters, so names use plain ones. */
export function safeFileName(name: string): string {
  return Array.from(name.normalize("NFC"), plainLetter)
    .join("")
    .replace(/[^\x20-\x7e]|[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Short code printed on documents so that a client and artisan can name the same record. */
export function reference(prefix: string, id: string): string {
  return `${prefix}-${id.slice(0, 8).toUpperCase()}`;
}

export function quoteReference(quote: { id: string; quote_number: string }): string {
  return quote.quote_number.trim() || reference("Q", quote.id);
}

/** Up to two letters, e.g. "Ada Obi" to "AO". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => Array.from(word.normalize("NFC"))[0].toUpperCase())
    .join("");
}

/** For comparing typed text: ignores case, accents and extra spaces. */
function comparable(text: string): string {
  return Array.from(text.normalize("NFC"), plainLetter)
    .join("")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function sameText(a: string, b: string): boolean {
  return comparable(a) === comparable(b);
}

/** Every word must appear, in any order, so "pipe pvc" finds "PVC pipe". */
export function includesText(text: string, query: string): boolean {
  const target = comparable(text);
  return comparable(query)
    .split(" ")
    .every((word) => target.includes(word));
}
