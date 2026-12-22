import { describe, expect, it } from "vitest";
import { serializeLeaderboard } from "@/engine/leaderboard";
import { sha256Hex } from "@/engine/hash";
import { AuditError } from "@/hyperliquid/errors";
import type { Agent } from "@/snapshot/agents";
import {
  type AgentOutcome,
  assembleBoard,
  auditAgent,
  BOARD_REFRESH_MS,
  firstUsable,
  isRetryable,
  refreshSlot,
} from "@/snapshot/board";
import { fixture, loadFixtureInputs } from "../../fixtures/replay";

const NOW = Date.UTC(2026, 11, 22, 9, 30);
const agent = (label: string, kind: Agent["kind"], name = label): Agent => ({
  address: fixture(label).address,
  name,
  kind,
  addedOn: "2026-12-20",
});
const audited = (label: string, computedAt = NOW) =>
  auditAgent(fixture(label).address, async () => loadFixtureInputs(label), computedAt);

describe("refresh slots (ADR 0025)", () => {
  it("gives every address a new slot once per period", () => {
    for (const index of [0, 5, 16]) {
      const first = refreshSlot(NOW, index, 17);
      expect(refreshSlot(NOW + BOARD_REFRESH_MS, index, 17)).toBe(first + 1);
      expect(refreshSlot(NOW + 10 * BOARD_REFRESH_MS, index, 17)).toBe(first + 10);
    }
  });

  it("spreads the list over the period, so the addresses never fall due together", () => {
    const count = 17;
    // The moment each address next changes slot, measured from one start of period.
    const start = Math.ceil(NOW / BOARD_REFRESH_MS) * BOARD_REFRESH_MS;
    const dueAfter = Array.from({ length: count }, (_, index) => {
      const slot = refreshSlot(start, index, count);
      let low = 0;
      let high = BOARD_REFRESH_MS;
      while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (refreshSlot(start + middle, index, count) > slot) high = middle;
        else low = middle + 1;
      }
      return low;
    }).sort((a, b) => a - b);
    const gaps = dueAfter.slice(1).map((time, i) => time - dueAfter[i]!);
    const even = BOARD_REFRESH_MS / count;
    for (const gap of gaps) expect(Math.abs(gap - even)).toBeLessThan(2);
    expect(new Set(dueAfter).size).toBe(count);
  });

  it("copes with a list of one, and of none", () => {
    expect(refreshSlot(NOW, 0, 1)).toBe(Math.floor(NOW / BOARD_REFRESH_MS));
    expect(refreshSlot(NOW, 0, 0)).toBe(Math.floor(NOW / BOARD_REFRESH_MS));
  });
});

describe("one address's audit as a value", () => {
  it("is the canonical report with its hash and the time it was computed", async () => {
    const outcome = await audited("account-active");
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.sha256).toBe(sha256Hex(outcome.json));
    expect(outcome.computedAt).toBe(NOW);
    expect(isRetryable(outcome)).toBe(false);
  });

  it("turns an audit error into its code", async () => {
    const outcome = await auditAgent(
      fixture("account-active").address,
      async () => {
        throw new AuditError("rate_limited", "busy");
      },
      NOW,
    );
    expect(outcome).toEqual({ ok: false, code: "rate_limited" });
    expect(isRetryable(outcome)).toBe(true);
  });

  it("does not hide a fault of our own", async () => {
    await expect(
      auditAgent(
        fixture("account-active").address,
        async () => {
          throw new TypeError("a bug");
        },
        NOW,
      ),
    ).rejects.toThrow("a bug");
  });

  it("retries what a later attempt can cure, and nothing else", () => {
    const codes = ["rate_limited", "upstream_error", "deferred"] as const;
    for (const code of codes) expect(isRetryable({ ok: false, code })).toBe(true);
    for (const code of [
      "no_history",
      "agent_wallet",
      "invalid_address",
      "kind_mismatch",
    ] as const) {
      expect(isRetryable({ ok: false, code })).toBe(false);
    }
  });
});

describe("which figures an address shows", () => {
  const good: AgentOutcome = { ok: true, json: "{}", sha256: "a".repeat(64), computedAt: 1 };
  const older: AgentOutcome = { ok: true, json: "{}", sha256: "b".repeat(64), computedAt: 0 };

  it("the newest usable candidate", () => {
    expect(firstUsable([good, older])).toBe(good);
    expect(firstUsable([{ ok: false, code: "deferred" }, older])).toBe(older);
    expect(
      firstUsable([{ ok: false, code: "upstream_error" }, { ok: false, code: "deferred" }, older]),
    ).toBe(older);
  });

  it("when none is usable, the reason is the newest attempt's", () => {
    expect(
      firstUsable([
        { ok: false, code: "rate_limited" },
        { ok: false, code: "deferred" },
      ]),
    ).toEqual({ ok: false, code: "rate_limited" });
    expect(firstUsable([])).toEqual({ ok: false, code: "deferred" });
  });
});

describe("assembling the board", () => {
  it("ranks the usable addresses and names the others, in list order", async () => {
    const agents = [
      agent("vault-small", "vault"),
      agent("account-active", "account"),
      agent("vault-hlp", "vault"),
      agent("account-perp-only", "account"),
    ];
    const outcomes: AgentOutcome[] = [
      await audited("vault-small", NOW - 5_000),
      await audited("account-active", NOW - 9_000),
      { ok: false, code: "upstream_error" },
      { ok: false, code: "deferred" },
    ];
    const board = assembleBoard({ agents, outcomes, now: NOW });
    expect(board.leaderboard.rows.map((row) => [row.name, row.rank])).toEqual([
      // account-active has +$13,202 in a skipped step: unranked (ADR 0037).
      ["vault-small", 1],
      ["account-active", null],
    ]);
    expect(board.leaderboard.listed).toBe(2);
    expect(board.leaderboard.snapshotDate).toBe("2026-12-22");
    expect(board.unavailable).toEqual([
      { address: agents[2]!.address, name: "vault-hlp", kind: "vault", code: "upstream_error" },
      { address: agents[3]!.address, name: "account-perp-only", kind: "account", code: "deferred" },
    ]);
    expect(board.updatedAt).toBe(NOW);
    expect(board.oldestAt).toBe(NOW - 9_000);
    expect(board.leaderboardSha256).toBe(sha256Hex(serializeLeaderboard(board.leaderboard)));
  });

  it("carries the list's name and claim, and the report's own hash", async () => {
    const outcome = await audited("account-active");
    const claim = { source: "https://example.com/claim", claimedBy: "Example" };
    const board = assembleBoard({
      agents: [{ ...agent("account-active", "account", "Listed name"), aiClaim: claim }],
      outcomes: [outcome],
      now: NOW,
    });
    const row = board.leaderboard.rows[0]!;
    expect(row.name).toBe("Listed name");
    expect(row.aiClaim).toEqual(claim);
    expect(outcome.ok && row.reportSha256 === outcome.sha256).toBe(true);
  });

  it("does not rank an address the list calls the wrong kind", async () => {
    const board = assembleBoard({
      agents: [agent("account-active", "vault")],
      outcomes: [await audited("account-active")],
      now: NOW,
    });
    expect(board.leaderboard.rows).toEqual([]);
    expect(board.unavailable.map(({ code }) => code)).toEqual(["kind_mismatch"]);
    expect(board.oldestAt).toBeNull();
  });

  it("does not rank a report that belongs to another address", async () => {
    const board = assembleBoard({
      agents: [agent("vault-small", "account")],
      outcomes: [await audited("account-active")],
      now: NOW,
    });
    expect(board.unavailable.map(({ code }) => code)).toEqual(["kind_mismatch"]);
  });

  it("is the same board whatever order the list is in, apart from the unavailable order", async () => {
    const agents = [agent("vault-small", "vault"), agent("account-active", "account")];
    const outcomes = [await audited("vault-small"), await audited("account-active")];
    const forward = assembleBoard({ agents, outcomes, now: NOW });
    const backward = assembleBoard({
      agents: [...agents].reverse(),
      outcomes: [...outcomes].reverse(),
      now: NOW,
    });
    expect(backward.leaderboardSha256).toBe(forward.leaderboardSha256);
  });
});
