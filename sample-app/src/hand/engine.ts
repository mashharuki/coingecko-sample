import hand from "./hand.json";

export { hand };
export type Action = "buy" | "sell" | "wait";
export const actionLabel = {
  buy: "10チップ買う",
  sell: "すべて売る",
  wait: "様子を見る",
};
type Trade = (typeof hand.trades)[number];

export function windowAt(index: number, trades = hand.trades) {
  const time = hand.cuts[index];
  const start = hand.cuts[index - 1] ?? hand.fromUtc;
  const visible = trades.filter((t) => t.time <= time);
  const recent = visible.filter((t) => t.time > start);
  const reference = visible.filter((t) => t.pool === 0);
  const last = reference.at(-1);
  if (!last) throw new Error("Missing reference price");
  return {
    time,
    last,
    series: reference.filter((t) => t.time > start),
    count: new Set(recent.map((t) => t.signature)).size,
    volume: recent.reduce((sum, t) => sum + t.volume, 0),
    activePools: new Set(recent.map((t) => t.pool)).size,
  };
}

export const clues = ["venues", "age", "size"] as const;
export type Clue = (typeof clues)[number];
export const clueName = {
  venues: "取引の偏り",
  age: "価格の鮮度",
  size: "取引の大きさ",
};
export function isClue(value: unknown): value is Clue {
  return clues.some((clue) => value === clue);
}

// The private card is dealt once, using only observations through the flop.
export function flopClues(trades = hand.trades) {
  const cutoff = hand.cuts[1];
  const visible = trades.filter((t) => t.time <= cutoff);
  const rows = visible.filter((t) => t.time > hand.cuts[0]);
  const counts = hand.pools.map(
    (_, i) =>
      new Set(rows.filter((t) => t.pool === i).map((t) => t.signature)).size,
  );
  const ages = hand.pools.map((_, i) => {
    const last = visible.filter((t) => t.pool === i).at(-1);
    return last ? (Date.parse(cutoff) - Date.parse(last.time)) / 1000 : null;
  });
  const amounts = rows.map((t) => t.volume).sort((a, b) => a - b);
  const mid = Math.floor(amounts.length / 2);
  const median = amounts.length
    ? (amounts[mid] + amounts[Math.floor((amounts.length - 1) / 2)]) / 2
    : null;
  return { counts, ages, median };
}
export function clueText(clue: Clue) {
  const { counts, ages, median } = flopClues();
  switch (clue) {
    case "venues":
      return (
        "プールA " +
        counts[0] +
        "件 ／ B " +
        counts[1] +
        "件。各プールで観測した取引署名の数。"
      );
    case "age":
      return (
        ages
          .map(
            (age, i) =>
              "プール" +
              (i === 0 ? "A" : "B") +
              " " +
              (age === null ? "観測なし" : age + "秒前"),
          )
          .join(" ／ ") + "。最後に約定した時刻を比較。"
      );
    case "size":
      return median === null
        ? "この区間の約定なし。"
        : "中央値 " +
            median.toLocaleString("ja-JP", {
              style: "currency",
              currency: "USD",
            }) +
            "。各プールで成立した売買を金額順に並べた中央の値。";
  }
}

export function nextFill(index: number): Trade {
  const fill = hand.trades.find(
    (t) => t.pool === 0 && t.time > hand.cuts[index],
  );
  if (!fill) throw new Error("Missing settlement trade");
  return fill;
}

type Book = { cash: number; units: number };
const startBook = (): Book => ({ cash: 100, units: 0 });

export function allowed(book: Book): Action {
  return book.units > 0 ? "sell" : "buy";
}

export function botAction(
  previous: number,
  current: number,
  book: Book,
  ages: (number | null)[],
): Action {
  if (!ages.every((age) => age !== null && age <= 120)) return "wait";
  if (book.units === 0 && current > previous) return "buy";
  if (book.units > 0 && current < previous) return "sell";
  return "wait";
}

function apply(book: Book, action: Action, price: number): Book {
  if (action === "wait") return book;
  if (action !== allowed(book)) throw new Error("Invalid action for holdings");
  return action === "buy"
    ? { cash: book.cash - 10, units: 10 / price }
    : { cash: book.cash + book.units * price, units: 0 };
}

export function play(actions: Action[]) {
  if (actions.length > 2) throw new Error("Hand already complete");
  let player = startBook(),
    bot = startBook();
  const log = [];
  for (const [index, action] of actions.entries()) {
    const previous = windowAt(index).last.price;
    const current = windowAt(index + 1).last.price;
    const opponent = botAction(previous, current, bot, flopClues().ages);
    const fill = nextFill(index + 1);
    player = apply(player, action, fill.price);
    bot = apply(bot, opponent, fill.price);
    log.push({ action, opponent, fill, previous, current });
  }
  return { player, bot, log };
}

export function score(book: Book, price: number) {
  return Math.round((book.cash + book.units * price) * 1000) / 1000;
}
