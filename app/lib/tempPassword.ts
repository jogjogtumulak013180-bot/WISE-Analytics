/**
 * Deterministic temporary password: base64 of the user's (trimmed,
 * lowercased) email address. No randomness, no secret involved — same email
 * always produces the same temp password, so it can be recomputed anywhere
 * (server API routes, or directly in the admin's browser for the Users
 * table) without storing or transmitting it separately.
 *
 * Uses btoa() rather than Node's Buffer specifically so this file works
 * unchanged in both server code (API routes) and client components (the
 * Users dashboard shows every pending user's temp password inline) —
 * Buffer isn't available in the browser.
 *
 * Security note: base64 is an ENCODING, not encryption — it's trivially
 * reversible by anyone who sees it, and just as trivially computable by
 * anyone who knows the target email. Between account creation and the
 * user's first login (which forces a password change via
 * must_change_password), this temp password is only as secret as the email
 * address itself. That's an accepted tradeoff here for simplicity; if
 * emails are ever guessable or public, treat this as effectively no
 * password until first login.
 */
export function deriveTempPassword(email: string): string {
  const normalized = email.trim().toLowerCase();
  return btoa(normalized);
}
