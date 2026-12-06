import { expect, test } from "bun:test";
import {
  flopClues,
  botAction,
  hand,
  windowAt,
  play,
  nextFill,
  score,
} from "../src/hand/engine";

test("future trades never affect information or the bot's first decision", () => {
  const first = windowAt(1);
  const mutated = hand.trades.map((t) =>
    t.time > first.time ? { ...t, price: t.price * 2 } : t,
  );
  expect(windowAt(1, mutated)).toEqual(first);
  expect(play(["wait"]).log[0].opponent).toBe("buy");
});
test("settlement uses the reference pool after each cutoff; unique signatures drive the count", () => {
  for (const index of [1, 2, 3]) {
    const fill = nextFill(index);
    expect(fill.pool).toBe(0);
    expect(fill.time > hand.cuts[index]).toBe(true);
    const rows = hand.trades.filter(
      (t) => t.time > hand.cuts[index - 1] && t.time <= hand.cuts[index],
    );
    expect(windowAt(index).count).toBe(
      new Set(rows.map((t) => t.signature)).size,
    );
  }
});
test("all legal paths settle deterministically, matching the bot ties", () => {
  for (const actions of [
    ["wait", "wait"],
    ["wait", "buy"],
    ["buy", "sell"],
    ["buy", "wait"],
  ] as const) {
    const result = play([...actions]);
    expect(result).toEqual(play([...actions]));
    expect(score(result.player, nextFill(3).price)).toBeGreaterThan(0);
  }
  const tie = play(["buy", "sell"]);
  expect(tie.player).toEqual(tie.bot);
  expect(() => play(["sell"])).toThrow();
  expect(() => play(["buy", "buy"])).toThrow();
  expect(() => play(["wait", "wait", "wait"])).toThrow();
});

test("private clues use only flop observations and freshness gates the bot", () => {
  const info = flopClues();
  expect(info.counts).toEqual([27, 66]);
  expect(info.ages).toEqual([116, 12]);
  expect(info.median).toBeGreaterThan(0);
  expect(flopClues(hand.trades.filter((t) => t.time <= hand.cuts[1]))).toEqual(
    info,
  );
  expect(botAction(100, 102, { cash: 100, units: 0 }, [121, 2])).toBe("wait");
});
