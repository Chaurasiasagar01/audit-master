import { describe, expect, it } from "vitest";
import { VAULT_FOLLOWERS_LIST_MAX } from "@/engine/constants";
import type { VaultFollower, VaultMeta } from "@/engine/inputs";
import { buildReport } from "@/engine/report";
import { vaultFollowers } from "@/engine/vault";
import { loadFixtureInputs } from "../../fixtures/replay";

const base = { name: "V", vaultAddress: "0xv", leader: "0xl", description: "" };
const follower = (n: number, vaultEquity = "10.5"): VaultFollower => ({
  user: `0x${n.toString(16).padStart(40, "0")}`,
  vaultEquity,
});
const leader: VaultFollower = { user: "Leader", vaultEquity: "1000" };
const vault = (followers?: VaultFollower[]): VaultMeta => ({ ...base, followers });

describe("vaultFollowers (ADR 0032)", () => {
  it("counts the listed addresses that hold a share, and never the leader", () => {
    expect(vaultFollowers(vault([leader, follower(1), follower(2)]))).toEqual({
      count: 2,
      capped: false,
    });
    expect(vaultFollowers(vault([leader]))).toEqual({ count: 0, capped: false });
    expect(vaultFollowers(vault([]))).toEqual({ count: 0, capped: false });
  });

  it("does not count a follower who has withdrawn everything", () => {
    expect(
      vaultFollowers(vault([leader, follower(1), follower(2, "0.0"), follower(3, "0")])).count,
    ).toBe(1);
  });

  it("says a full list is a lower bound", () => {
    expect(VAULT_FOLLOWERS_LIST_MAX).toBe(100);
    const full = [leader, ...Array.from({ length: 99 }, (_, i) => follower(i + 1))];
    expect(vaultFollowers(vault(full))).toEqual({ count: 99, capped: true });
    expect(vaultFollowers(vault(full.slice(0, 99)))).toEqual({ count: 98, capped: false });
  });

  it("is missing, not zero, when Hyperliquid sent no list", () => {
    expect(vaultFollowers(vault(undefined))).toEqual({ count: null, capped: false });
  });
});

describe("the report's follower count", () => {
  it("is on a vault's report, from the recorded list", async () => {
    const small = buildReport(await loadFixtureInputs("vault-small"));
    expect(small.subject.vault).toMatchObject({ followers: 10, followersCapped: false });
    const hlp = buildReport(await loadFixtureInputs("vault-hlp"));
    expect(hlp.subject.vault).toMatchObject({ followers: 99, followersCapped: true });
  });

  it("an account's report has no vault section at all", async () => {
    expect(buildReport(await loadFixtureInputs("account-active")).subject.vault).toBeNull();
  });
});
