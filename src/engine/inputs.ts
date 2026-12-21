/**
 * The raw inputs of one audit: everything fetchInputs returns and everything
 * buildReport consumes (ADR 0002). Types only; the Zod schemas that produce
 * these values live in src/hyperliquid/schemas.ts and are checked against
 * these types at compile time.
 *
 * Values copied from the API stay as the decimal strings the API returned
 * (spec 04.1 rule 4).
 */

/** `[timestampMs, "decimal"]` */
export type SeriesPoint = [number, string];

export type PortfolioWindow = {
  accountValueHistory: SeriesPoint[];
  pnlHistory: SeriesPoint[];
  vlm: string;
};

/** The `portfolio` response as returned: `[windowName, window]` pairs. */
export type Portfolio = Array<[string, PortfolioWindow]>;

export type Fill = {
  closedPnl: string;
  coin: string;
  dir: string;
  fee: string;
  feeToken: string;
  builderFee?: string | undefined;
  px: string;
  sz: string;
  /** Position in the coin before this fill. */
  startPosition: string;
  side: string;
  time: number;
  tid: number;
  oid: number;
  hash: string;
};

export type FundingItem = {
  time: number;
  hash: string;
  delta: {
    type: "funding";
    coin: string;
    usdc: string;
    szi: string;
    fundingRate: string;
  };
};

/**
 * One non-funding ledger update. Beyond `type`, the fields of `delta` differ
 * by type and are not a contract; the timeline reads the ones it knows and
 * treats the rest as absent (ADR 0023).
 */
export type LedgerItem = {
  time: number;
  hash: string;
  delta: { type: string; [field: string]: unknown };
};

export type Candle = {
  /** Open time, ms. */
  t: number;
  /** Close time, ms. */
  T: number;
  o: string;
  h: string;
  l: string;
  c: string;
};

export type UserRole = {
  role: string;
  data?: { user?: string | undefined; master?: string | undefined } | undefined;
};

/**
 * One row of a vault's follower list. `user` is an address, or the word
 * "Leader" for the leader's own share. Other fields are kept as returned.
 */
export type VaultFollower = { user: string; vaultEquity: string; [field: string]: unknown };

/** `vaultDetails` without `portfolio` (lifted to `AuditInputs.portfolio`). */
export type VaultMeta = {
  name: string;
  vaultAddress: string;
  leader: string;
  description: string;
  /** At most 100 rows, the leader among them (ADR 0032). Absent if Hyperliquid sends none. */
  followers?: VaultFollower[] | undefined;
};

export type SubjectKind = "account" | "vault";

export type AuditInputs = {
  /** Lower-case 0x address. */
  address: string;
  kind: SubjectKind;
  role: UserRole;
  portfolio: Portfolio;
  vault: VaultMeta | null;
  /** Ascending by time, de-duplicated by `tid`. */
  fills: Fill[];
  /** False when the page budget ran out before the end of the fills was reached. */
  fillsComplete: boolean;
  /** Ascending by time, de-duplicated by `(time, coin)`. Starts at the first fill. */
  funding: FundingItem[];
  /** False when the page budget ran out, or when there were no fills to bound the window. */
  fundingComplete: boolean;
  /** Ascending by time, de-duplicated by `(time, hash, type)`. The event timeline (ADR 0023). */
  ledger: LedgerItem[];
  /** False when the page budget ran out before the end of the ledger was reached. */
  ledgerComplete: boolean;
  /**
   * Null unless the ledger was read in two parts (ADR 0035): the earliest
   * events up to the page budget, then every event from this time on. The
   * events between the last one before this time and this time were not read.
   */
  ledgerTailFrom: number | null;
  /** BTC daily candles, ascending. The last one may still be open. */
  btcCandles: Candle[];
};
