import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AgentListError, isIsoDate, parseAgentList } from "@/snapshot/agents";

const ROOT = path.resolve(__dirname, "../../..");
const AGENTS_FILE = path.join(ROOT, "data/agents.json");
const FIXTURE_LIST = path.join(ROOT, "tests/fixtures/agents.json");

const A = "0x00000000000000000000000000000000000000aa";
const B = "0x00000000000000000000000000000000000000bb";
const valid = (overrides: Record<string, unknown> = {}) => ({
  address: A,
  name: "Example",
  kind: "account",
  aiClaim: { source: "https://example.com/claim", claimedBy: "Example team" },
  addedOn: "2026-12-21",
  ...overrides,
});

const problems = (list: unknown): string[] => {
  try {
    parseAgentList(list);
  } catch (error) {
    if (error instanceof AgentListError) return error.problems;
    throw error;
  }
  return [];
};

describe("agent list validation (spec 06.1)", () => {
  it("accepts an entry with a sourced claim and one without a claim", () => {
    const { aiClaim: _aiClaim, ...noClaim } = valid({ address: B, kind: "vault" });
    const list = parseAgentList([valid(), noClaim]);
    expect(list).toHaveLength(2);
    expect(list[0]!.aiClaim?.source).toBe("https://example.com/claim");
    expect(list[1]!.aiClaim).toBeUndefined();
  });

  it.each([
    ["not 0x plus 40 hex", "0x123"],
    ["upper-case hex", `0x${"AB".repeat(20)}`],
    ["mixed case", "0x00000000000000000000000000000000000000Aa"],
    ["no 0x prefix", "00".repeat(21)],
    ["padded", ` ${A}`],
  ])("rejects an address that is %s", (_name, address) => {
    expect(problems([valid({ address })])).toEqual([
      "entry 0.address: must be 0x plus 40 lower-case hex characters",
    ]);
  });

  it("rejects a duplicate address and names both entries", () => {
    expect(problems([valid(), valid({ address: B }), valid({ name: "Again" })])).toEqual([
      `entry 2.address: duplicate of entry 0 (${A})`,
    ]);
  });

  it.each([
    "http://example.com/claim",
    "example.com/claim",
    "javascript:alert(1)",
    "",
    "ftp://x.y",
  ])("rejects a claim source that is not an https URL: %s", (source) => {
    expect(problems([valid({ aiClaim: { source, claimedBy: "Example" } })])).toEqual([
      "entry 0.aiClaim.source: must be an https:// URL",
    ]);
  });

  it("rejects a claim without a source: no source, no label", () => {
    expect(problems([valid({ aiClaim: { claimedBy: "Example" } })])).toHaveLength(1);
    expect(
      problems([valid({ aiClaim: { source: "https://example.com", claimedBy: "" } })]),
    ).toHaveLength(1);
  });

  it("rejects a kind that is not account or vault", () => {
    expect(problems([valid({ kind: "agent" })])[0]).toContain("entry 0.kind");
  });

  it("rejects an empty name, a bad date, an unknown field and a list that is not an array", () => {
    expect(problems([valid({ name: " " })])[0]).toContain("entry 0.name");
    expect(problems([valid({ addedOn: "21/12/2026" })])[0]).toContain("entry 0.addedOn");
    expect(problems([valid({ addedOn: "2026-02-30" })])[0]).toContain("entry 0.addedOn");
    expect(problems([valid({ isAi: true })])).toHaveLength(1);
    expect(problems({ agents: [] })[0]).toContain("list");
  });

  it("reports every problem at once", () => {
    expect(problems([valid({ address: "0x1", kind: "bot" }), valid({ name: "" })])).toHaveLength(3);
  });

  it("knows a real calendar date", () => {
    expect(isIsoDate("2026-12-23")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-12-23T00:00:00Z")).toBe(false);
  });
});

describe("the committed lists", () => {
  // CI's agent-list validation (spec 07.5). The list is Priyansh's and arrives later.
  it.skipIf(!existsSync(AGENTS_FILE))("data/agents.json is valid", () => {
    const agents = parseAgentList(JSON.parse(readFileSync(AGENTS_FILE, "utf8")));
    expect(agents.length).toBeGreaterThan(0);
  });

  it("the fixture list is valid, makes no AI-agent claim, and is not the real list", () => {
    const agents = parseAgentList(JSON.parse(readFileSync(FIXTURE_LIST, "utf8")));
    expect(agents).toHaveLength(6);
    expect(agents.every((agent) => agent.aiClaim === undefined)).toBe(true);
    expect(agents.every((agent) => agent.name.startsWith("Recorded fixture "))).toBe(true);
  });
});
