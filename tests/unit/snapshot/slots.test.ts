import { describe, expect, it } from "vitest";
import { countdownText } from "@/components/NextUpdate";
import { BOARD_REFRESH_MS, nextRefreshAt, nextSlotStart, refreshSlot } from "@/snapshot/slots";

const NOW = Date.parse("2026-12-23T10:17:00Z");
const COUNT = 26;

describe("when a listed address is next due (ADR 0025)", () => {
  it("is the moment its slot number changes", () => {
    for (let index = 0; index < COUNT; index += 1) {
      const due = nextSlotStart(NOW, index, COUNT);
      expect(due).toBeGreaterThan(NOW);
      expect(due - NOW).toBeLessThanOrEqual(BOARD_REFRESH_MS);
      expect(refreshSlot(due - 1, index, COUNT)).toBe(refreshSlot(NOW, index, COUNT));
      expect(refreshSlot(due, index, COUNT)).toBe(refreshSlot(NOW, index, COUNT) + 1);
    }
  });

  it("is strictly after now, also exactly on a boundary", () => {
    const boundary = nextSlotStart(NOW, 0, COUNT);
    expect(nextSlotStart(boundary, 0, COUNT)).toBe(boundary + BOARD_REFRESH_MS);
  });
});

describe("the leaderboard's next update", () => {
  it("is the earliest of the addresses' next slots", () => {
    const all = Array.from({ length: COUNT }, (_, index) => nextSlotStart(NOW, index, COUNT));
    expect(nextRefreshAt(NOW, COUNT)).toBe(Math.min(...all));
  });

  it("is never further off than one address's share of the 3 hours", () => {
    const share = Math.ceil(BOARD_REFRESH_MS / COUNT);
    for (let step = 0; step < 200; step += 1) {
      const at = NOW + step * 97_001;
      const due = nextRefreshAt(at, COUNT)!;
      expect(due).toBeGreaterThan(at);
      expect(due - at).toBeLessThanOrEqual(share + 1);
    }
  });

  it("with one address is every 3 hours, and with none there is no update", () => {
    expect(nextRefreshAt(0, 1)).toBe(BOARD_REFRESH_MS);
    expect(nextRefreshAt(NOW, 0)).toBeNull();
  });
});

describe("the countdown", () => {
  it("is hours, minutes and seconds, two digits each", () => {
    expect(countdownText(4 * 60_000 + 12_000)).toBe("00:04:12");
    expect(countdownText(2 * 3_600_000 + 59 * 60_000 + 7_000)).toBe("02:59:07");
  });

  it("rounds a part of a second up, and stops at zero", () => {
    expect(countdownText(1)).toBe("00:00:01");
    expect(countdownText(0)).toBe("00:00:00");
    expect(countdownText(-5_000)).toBe("00:00:00");
  });
});
