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
): Action {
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
    const opponent = botAction(previous, current, bot);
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
