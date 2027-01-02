/**
 * Converts a typed phone number to the digits-only international form wa.me needs.
 * Accepts Nigerian mobiles (0803…, 803…, 234803…, +234 (0)803…) and foreign numbers with a "+".
 * Returns null when the number is not usable.
 */
export function toWhatsAppNumber(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const national = digits.replace(/^234/, "").replace(/^0/, "");
  if (/^[789]\d{9}$/.test(national)) return `234${national}`;
  const isForeign = input.trim().startsWith("+") && !digits.startsWith("234");
  return isForeign && /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** How a saved number is usually written, e.g. "0803 123 4567", or "+44…" for a foreign one. */
export function localPhone(number: string): string {
  const [, a, b, c] = number.match(/^234(\d{3})(\d{3})(\d{4})$/) ?? [];
  if (a) return `0${a} ${b} ${c}`;
  return number && `+${number}`;
}
