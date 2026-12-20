import { ERROR_TEXTS, ERROR_UI } from "@/content/errors";
import { BRAND, DISCLAIMER } from "@/content/site";
import type { Report } from "@/engine/report";
import { isAddress } from "@/hyperliquid/address";
import type { AuditErrorCode } from "@/hyperliquid/errors";
import { shortAddress } from "./format";

/**
 * Everything the share image says (spec 05.3): the brand, the shortened
 * address, the verdict sentence and the "past data only" line. Nothing
 * else: no figures, no rank, no chart. Every string already exists
 * elsewhere; the image adds no wording of its own.
 *
 * A PNG's text cannot be tested, so the image is drawn from this value and
 * this function is what the unit tests check.
 */
export type ShareImageContent = {
  brand: string;
  /** Shortened, lower case. Null when the input is not an address. */
  address: string | null;
  /** The verdict of a report, or the error sentence when there is no report. */
  sentence: string;
  /** Which of the two the sentence is. An error never carries a verdict. */
  sentenceKind: "verdict" | "error";
  disclaimer: string;
};

/** The part of an audit result the image needs. `null` is a failure outside spec 05.6. */
export type ShareImageSource =
  { ok: true; json: string } | { ok: false; code: AuditErrorCode } | null;

export function shareImageContent(
  addressInput: string,
  result: ShareImageSource,
): ShareImageContent {
  const trimmed = addressInput.trim();
  const base = {
    brand: BRAND,
    address: isAddress(trimmed) ? shortAddress(trimmed.toLowerCase()) : null,
    disclaimer: DISCLAIMER,
  };
  if (result === null) {
    return { ...base, sentence: ERROR_UI.unexpected.text, sentenceKind: "error" };
  }
  if (!result.ok) {
    return { ...base, sentence: ERROR_TEXTS[result.code].text, sentenceKind: "error" };
  }
  const report = JSON.parse(result.json) as Report;
  return {
    ...base,
    address: shortAddress(report.subject.address),
    sentence: report.verdict.text,
    sentenceKind: "verdict",
  };
}

/** The image as plain text, in reading order: its alt text. */
export function shareImageAlt(content: ShareImageContent): string {
  return [content.brand, content.address, content.sentence, content.disclaimer]
    .filter((part): part is string => part !== null)
    .join(" · ");
}

/** Link-preview size. */
export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;
export const SHARE_IMAGE_TYPE = "image/png";

/**
 * Type size for the sentence, so the longest one wraps inside the image
 * instead of being clipped. Layout only: the text is never shortened.
 */
export function shareSentenceFontSize(sentence: string): number {
  const length = Array.from(sentence).length;
  if (length <= 80) return 68;
  if (length <= 130) return 58;
  if (length <= 190) return 50;
  if (length <= 280) return 42;
  return 34;
}

/** Where the share image of an address is served. */
export function shareImagePath(addressInput: string): string {
  return `/a/${encodeURIComponent(addressInput)}/opengraph-image`;
}
