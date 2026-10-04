/**
 * Pure rules of the WhatsApp notices (WhatsApp fase 1): consent and the recipient number. No I/O; tests in
 * `whatsapp.rules.test.ts`.
 */

/** The consent fields of a `User` (subset of the Prisma row). */
export interface WhatsAppConsentState {
  whatsappOptInAt: Date | null;
  whatsappOptOutAt: Date | null;
}

/**
 * Whether the customer currently accepts WhatsApp notices: an opt-in exists and no opt-out came after it. A new
 * opt-in after an opt-out counts again (the customer ticked the box once more).
 */
export function hasWhatsAppConsent(state: WhatsAppConsentState): boolean {
  if (state.whatsappOptInAt === null) {
    return false;
  }
  return state.whatsappOptOutAt === null || state.whatsappOptOutAt.getTime() < state.whatsappOptInAt.getTime();
}

/**
 * Whether a public booking should record a WhatsApp opt-in: only when the customer explicitly ticked the box and does
 * not already have the consent. An unticked or absent box never withdraws it (same rule as the marketing consent).
 */
export function shouldRecordWhatsAppOptIn(requested: boolean | undefined, state: WhatsAppConsentState): boolean {
  return requested === true && !hasWhatsAppConsent(state);
}

/**
 * The number WhatsApp's API expects (`to`: country code and number, digits only), from a `User.phoneNumber`
 * (`/^\+?[0-9]{6,15}$/`, `validation/user.rules.ts`).
 *
 * - `+34600111222` or `0034600111222` → `34600111222`.
 * - `600111222` (no international prefix) → `34600111222` with `countryCode` `34`; `null` without a `countryCode`,
 *   because guessing a country could message a stranger.
 * - Anything that is not 8-15 digits once built → `null`.
 *
 * @param phoneNumber - the customer's phone as stored.
 * @param countryCode - the tenant's default calling code (digits), or `null`.
 * @returns the recipient, or `null` when no safe one can be built (the notice then goes by email only).
 */
export function toWhatsAppRecipient(phoneNumber: string, countryCode: string | null): string | null {
  const trimmed = phoneNumber.trim();
  let digits: string;
  if (trimmed.startsWith("+")) {
    digits = trimmed.slice(1);
  } else if (trimmed.startsWith("00")) {
    digits = trimmed.slice(2);
  } else if (countryCode !== null && /^[1-9]\d{0,2}$/.test(countryCode)) {
    digits = `${countryCode}${trimmed.replace(/^0+/, "")}`;
  } else {
    return null;
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}
