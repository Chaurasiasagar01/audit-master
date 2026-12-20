import { AuditError } from "./errors";

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

/** Spec 02, fetch rule 7 [Proposed]: `0x` plus 40 hex characters. */
export function isAddress(input: string): boolean {
  return ADDRESS_PATTERN.test(input);
}

/** Validates and lower-cases an address, or throws `invalid_address`. */
export function normalizeAddress(input: string): string {
  const trimmed = input.trim();
  if (!isAddress(trimmed)) {
    throw new AuditError("invalid_address", "Not a 0x address with 40 hex characters.");
  }
  return trimmed.toLowerCase();
}
