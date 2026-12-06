import {
  clues,
  clueName,
  clueText,
  type Clue,
  actionLabel,
  allowed,
  hand,
  nextFill,
  play,
  score,
  windowAt,
  type Action,
} from "../src/hand/engine";

const actions: Action[] = [];
console.log(
  "Market Hand · AAPLx · " + hand.fromUtc.slice(0, 10) + " · 仮想100チップ",
);
let clue: Clue | undefined;
console.log(
  "公開価格",
  windowAt(0).last.price.toFixed(2),
  "→",
  windowAt(1).last.price.toFixed(2),
);
while (!clue) {
  const choice = prompt(
    "1枚だけめくる　1: 取引の偏り / 2: 価格の鮮度 / 3: 取引の大きさ",
  );
  if (choice === null) process.exit(0);
  clue = clues[Number(choice) - 1];
}
console.log(clueName[clue], clueText(clue));
while (actions.length < 2) {
  const stage = windowAt(actions.length + 1);
  const order = allowed(play(actions).player);
  console.log(stage.time, "価格 USD", stage.last.price.toFixed(3));
  const answer = prompt("1: " + actionLabel[order] + " / 2: 様子を見る");
  if (answer === null) process.exit(0);
  if (answer === "1" || answer === "2")
    actions.push(answer === "1" ? order : "wait");
}
const result = play(actions);
console.table(
  result.log.map((row) => ({
    あなた: actionLabel[row.action],
    bot: actionLabel[row.opponent],
    USD: row.fill.price,
  })),
);
const mark = nextFill(3).price;
console.log(
  "最終チップ　あなた",
  score(result.player, mark),
  "／ bot",
  score(result.bot, mark),
);

console.log("あなたの手札:", clueName[clue], "／ bot: 価格の鮮度");
