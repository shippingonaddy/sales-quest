// ─── Sensitive number check ───────────────────────────────────────────────────
// Pay tracking never needs a customer's Social Security or card number, so the
// app refuses to store one. Used by the forms and enforced again on the server.

const SSN = /(?<!\d)(?!000|666|9\d\d)\d{3}([- ])(?!00)\d{2}\1(?!0000)\d{4}(?!\d)/;
const CARD_CANDIDATE = /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g;

function passesLuhn(digits: string): boolean {
  const sum = [...digits].reverse().reduce((total, char, index) => {
    const digit = Number(char);
    if (index % 2 === 0) return total + digit;
    return total + (digit > 4 ? digit * 2 - 9 : digit * 2);
  }, 0);
  return sum % 10 === 0;
}

export function findSensitive(text: string): "Social Security number" | "card number" | null {
  if (SSN.test(text)) return "Social Security number";
  const candidates = text.match(CARD_CANDIDATE) ?? [];
  return candidates.some((c) => passesLuhn(c.replace(/\D/g, ""))) ? "card number" : null;
}
