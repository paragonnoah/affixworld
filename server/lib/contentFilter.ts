import { TRPCError } from "@trpc/server";

/**
 * Blocks phone numbers, emails, and links that would let two users move a
 * conversation off-platform. Deliberately layered rather than one big regex:
 * a Kenyan-mobile-shaped pattern (catches any spacing/punctuation between
 * digits), a generic long-digit backstop for other formats, a spelled-out
 * digit-word run, email obfuscation ("name (at) domain (dot) com"), links,
 * and named external apps.
 *
 * No filter here is bulletproof — spelled-out numbers split across several
 * messages, homoglyphs, or a screenshot of a phone number all slip past text
 * matching. This raises the bar against casual attempts; it is not a
 * replacement for the reports/moderation feature as a backstop.
 */

const ZERO_WIDTH = /[​-‍﻿­]/g;
const SEP = "[\\s\\-.()_]{0,3}";
const NUM_WORD = "(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)";

const PATTERNS: RegExp[] = [
  // Kenyan mobile shape: 0|254|+254, then 7 or 1, then 8 more digits — any
  // small amount of spacing/punctuation allowed between each digit.
  new RegExp(`(?:\\+?254${SEP}|0${SEP})[17](?:${SEP}\\d){8}\\b`),
  // Generic long digit run (backstop for other formats). Commas and slashes
  // are excluded from the allowed filler so grouped prices ("1,200,000") and
  // dates ("20/09/2026") don't false-positive.
  /(?:\d[^\d,/]{0,3}){9,}/,
  // Spelled-out digits — six or more number-words close together.
  new RegExp(`\\b${NUM_WORD}(?:[\\s,\\-]{0,3}${NUM_WORD}){5,}\\b`, "i"),
  // Email address, including "name (at) domain (dot) com" style obfuscation.
  /@|\b[\w.-]+\s*[[(]?\s*(?:at)\s*[\])]?\s*[\w-]+\s*[[(]?\s*(?:dot|\.)\s*[\])]?\s*(?:com|ke|co|net|org)\b/i,
  // Links.
  /https?:\/\/|www\.|\.(?:com|ke|net|org)\b/i,
  // Named external channels.
  /wa\.me|whatsapp|telegram|t\.me|\bsignal\b|\bimo\b|snapchat|instagram|\btiktok\b|\bviber\b|\bskype\b|messenger|facebook\.com|fb\.com/i,
];

export function containsContactInfo(text: string | null | undefined) {
  if (!text) return false;
  const normalized = text.replace(ZERO_WIDTH, "");
  return PATTERNS.some(p => p.test(normalized));
}

/** Throws a BAD_REQUEST if the text contains a phone number, email address, or link. */
export function assertNoContactInfo(
  text: string | null | undefined,
  message = "Must not contain phone numbers, email addresses, or links."
) {
  if (containsContactInfo(text))
    throw new TRPCError({ code: "BAD_REQUEST", message });
}
