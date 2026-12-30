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
