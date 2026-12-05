import { useEffect, useRef, useState } from "react";
import {
  actionLabel,
  allowed,
  hand,
  nextFill,
  play,
  score,
  windowAt,
  type Action,
} from "./engine";
import "./table.css";

type Session = {
  started: boolean;
  actions: Action[];
  replay: boolean;
  wanted: boolean;
};
const fresh: Session = {
  started: false,
  actions: [],
  replay: false,
  wanted: false,
};
const storageKey = "market-hand:" + hand.id;
function restore(): Session {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (
      saved?.started !== true ||
      !Array.isArray(saved.actions) ||
      !saved.actions.every((a: string) => Object.hasOwn(actionLabel, a))
    )
      return fresh;
    play(saved.actions);
    return { ...fresh, ...saved };
  } catch {
    return fresh;
  }
}

const usd = (v: number) =>
  v.toLocaleString("ja-JP", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const clock = (t: string) => t.slice(11, 16);
const names = ["フロップ", "ターン", "リバー"];
function Chart({ prices }: { prices: number[] }) {
  const low = Math.min(...prices),
    range = Math.max(...prices) - low || 1;
  const points = prices
    .map(
      (p, i) =>
        3 +
        (94 * i) / Math.max(1, prices.length - 1) +
        "," +
        (29 - (25 * (p - low)) / range),
    )
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 34"
      role="img"
      aria-label="基準プールの約定価格の推移"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}
export default function Game() {
  const [session, setSession] = useState(restore);
  const [notice, setNotice] = useState("");
  const [shareLink, setShareLink] = useState("");
  const lastClick = useRef(-Infinity);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(session));
    } catch {
      /* Storage is optional. */
    }
  }, [session]);
  const { actions, started } = session,
    round = actions.length,
    done = round === 2;
  const result = play(actions);
  const phase = Math.min(3, round + 1);
  const view = windowAt(phase);
  const final = done ? nextFill(3) : null;
  const player = score(result.player, final?.price ?? view.last.price),
    bot = score(result.bot, final?.price ?? view.last.price);
  const differing = result.log.findIndex((row) => row.action !== row.opponent);
  function choose(action: Action, time: number) {
    if (time - lastClick.current < 500) return;
    lastClick.current = time;
    setSession((s) =>
      s.actions.length === round && round < 2
        ? { ...s, actions: [...s.actions, action] }
        : s,
    );
  }
  async function share() {
    const url = new URL("/hand/?case=" + hand.id, location.origin).href;
    try {
      if (navigator.share)
        await navigator.share({ title: "Market Hand｜週末のApple", url });
      else {
        await navigator.clipboard.writeText(url);
        setNotice("対戦リンクをコピーしました");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setShareLink(url);
    }
  }
  return (
    <main className="felt">
      <header>
        <strong>♠ Market Hand</strong>
        <span>SOLANA · AAPLx</span>
      </header>
      <article>
        <p className="edition">
          WEEKEND SESSION <span>05 DEC 2026</span>
        </p>
        <h1>
          {!started ? "週末のApple" : done ? "ショーダウン" : names[round]}
        </h1>
        {!started ? (
          <>
            <p className="lead">
              土曜の市場で、Apple株トークンを買う？
              <br />
              実際の取引をめくり、100チップでbotと勝負。
            </p>
            <div className="deck" aria-hidden="true">
              <i>♣</i>
              <i>♥</i>
              <i>
                A<span>♠</span>
              </i>
            </div>
            <button
              className="gold"
              onClick={() => setSession({ ...fresh, started: true })}
            >
              1ハンド遊ぶ　→
            </button>
            <small>約60秒 · 仮想チップ · ウォレット不要</small>
          </>
        ) : (
          <>
            <p className="lead">
              {done
                ? player === bot
                  ? "引き分け"
                  : player > bot
                    ? "あなたの勝ち"
                    : "botの勝ち"
                : "土曜のAAPLx。次の取引を読む。"}{" "}
              <span className="replay">{session.replay ? "再戦" : ""}</span>
            </p>
            <div className="stage" aria-label="進行状況">
              {names.map((n, i) => (
                <span key={n} className={i === round ? "current" : ""}>
                  {n}
                </span>
              ))}
            </div>
            <p className="stamp">
              {clock(hand.cuts[phase - 1])}–{clock(view.time)} UTC · Solana
              の2プール
            </p>
            <div className="cards" key={phase}>
              <div>
                <em>♠</em>
                <label>約定価格</label>
                <b>{usd(view.last.price)}</b>
                <Chart
                  prices={[
                    windowAt(phase - 1).last.price,
                    ...view.series.map((t) => t.price),
                  ]}
                />
                <footer>区間開始 {usd(windowAt(phase - 1).last.price)}</footer>
              </div>
              <div>
                <em>♦</em>
                <label>取引件数</label>
                <b>
                  {view.count}
                  <small> 件</small>
                </b>
                <footer>{view.activePools}プールで観測</footer>
              </div>
              <div>
                <em>♣</em>
                <label>売買額</label>
                <b>
                  {view.volume.toLocaleString("ja-JP", {
                    style: "currency",
                    currency: "USD",
                    maximumFractionDigits: 0,
                  })}
                </b>
                <footer>プール別の合計</footer>
              </div>
            </div>
            {!done ? (
              <>
                <p className="position">
                  手持ち {result.player.cash.toFixed(2)} チップ　／　保有{" "}
                  {result.player.units.toFixed(4)} AAPLx
                </p>
                <div className="choices">
                  <button
                    className="gold"
                    onClick={(e) => choose(allowed(result.player), e.timeStamp)}
                  >
                    {actionLabel[allowed(result.player)]}
                  </button>
                  <button onClick={(e) => choose("wait", e.timeStamp)}>
                    様子を見る
                  </button>
                </div>
                <small>あなたの決定後、次の約定で仮想売買します。</small>
              </>
            ) : (
              <>
                <div className="scores">
                  <p>
                    あなた<strong>{player.toFixed(3)}</strong>
                  </p>
                  <p>
                    bot<strong>{bot.toFixed(3)}</strong>
                  </p>
                </div>
                <p>
                  {differing < 0
                    ? "2回とも同じ判断。最終チップも同じです。"
                    : names[differing] +
                      "で初めて判断が分かれました。あなたは「" +
                      actionLabel[result.log[differing].action] +
                      "」、botは「" +
                      actionLabel[result.log[differing].opponent] +
                      "」。"}
                </p>
                <details>
                  <summary>botの手と、答え合わせの約定を見る</summary>
                  <p>
                    直前の区間より価格が上がれば10チップ購入。保有中に下がれば全売却。ほかは待機します。
                  </p>
                  {result.log.map((r, i) => (
                    <p key={i}>
                      {names[i]} · {usd(r.previous)} → {usd(r.current)}
                      <br />
                      あなた：{actionLabel[r.action]} ／ bot：
                      {actionLabel[r.opponent]}
                      <br />
                      <a
                        href={
                          "https://explorer.solana.com/tx/" + r.fill.signature
                        }
                      >
                        採点に使った約定 {usd(r.fill.price)} ↗
                      </a>
                    </p>
                  ))}
                  {final && (
                    <a
                      href={"https://explorer.solana.com/tx/" + final.signature}
                    >
                      終了評価 {usd(final.price)} ↗
                    </a>
                  )}
                  <p>
                    1チップ＝仮想1
                    USD。各時刻の後、基準プールで最初に観測した有効価格を共通使用。手数料とスリッページは省略しています。
                  </p>
                </details>
                <div className="choices">
                  <button className="gold" onClick={share}>
                    友達にこのハンドを出す
                  </button>
                  <button
                    disabled={session.wanted}
                    onClick={() => setSession((s) => ({ ...s, wanted: true }))}
                  >
                    {session.wanted
                      ? "希望を端末に記録済み"
                      : "別の日も遊びたい"}
                  </button>
                </div>
                {shareLink && (
                  <input
                    aria-label="共有リンク"
                    readOnly
                    value={shareLink}
                    onFocus={(e) => e.target.select()}
                  />
                )}
                <p role="status">{notice}</p>
                <button
                  className="plain"
                  onClick={() => {
                    setSession((s) => ({
                      ...fresh,
                      started: true,
                      replay: true,
                      wanted: s.wanted,
                    }));
                    setNotice("");
                    setShareLink("");
                  }}
                >
                  同じハンドを再戦
                </button>
              </>
            )}
          </>
        )}
      </article>
      <aside>
        Market data by <a href="https://www.coingecko.com/">CoinGecko</a> ·
        Solana の過去の約定
      </aside>
    </main>
  );
}
