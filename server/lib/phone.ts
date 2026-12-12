/**
 * Convert an explicitly international phone number to canonical E.164.
 * A country code is mandatory; local-number country guessing is unsafe.
 */
export function normalizePhoneE164(value: string) {
  const raw = value.trim();
  if (!raw) throw new Error("Phone number is required.");

  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);

  if (!/^[1-9]\d{7,14}$/.test(digits))
    throw new Error(
      "Enter an international phone number with its country code, for example +254 712 345 678, 00256 772 123 456, or 14155552671."
    );
  return `+${digits}`;
}

export function whatsappRecipient(value: string) {
  const stored = value.trim();
  // Meta webhooks and waContacts use canonical E.164 digits without a leading +.
  // User-entered values are validated with normalizePhoneE164 before storage.
  if (/^[1-9]\d{7,14}$/.test(stored)) return stored;
  return normalizePhoneE164(value).slice(1);
}
