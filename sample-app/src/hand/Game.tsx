import { useEffect, useRef, useState } from "react";
import {
  clues,
  clueName,
  clueText,
  isClue,
  type Clue,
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
  clue: Clue | null;
  started: boolean;
  actions: Action[];
  replay: boolean;
  wanted: boolean;
  deadline: number;
  gate: number;
  timedOut: number[];
};
const fresh: Session = {
  clue: null,
  started: false,
  actions: [],
  replay: false,
  wanted: false,
  deadline: 0,
  gate: 0,
  timedOut: [],
};
const raceMode = new URLSearchParams(location.search).get("mode") === "race";
const raceDuration = 12_000;
const storageKey =
  (raceMode ? "race:" : "") + "market-hand:one-card:" + hand.id;
function restore(): Session {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (
      saved?.started !== true ||
      (saved.clue !== null && !isClue(saved.clue)) ||
      !Array.isArray(saved.actions) ||
      !saved.actions.every((a: string) => Object.hasOwn(actionLabel, a))
    )
      return fresh;
    if (saved.actions.length && !isClue(saved.clue)) return fresh;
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
  const [opened, setOpened] = useState<Clue[]>([]);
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
  const [now, setNow] = useState(Date.now);
  const gateCount = 3;
  const samples = [
    windowAt(phase - 1).last.price,
    ...view.series.map((t) => t.price),
  ];
  // Each barrier follows a consecutive price move from the visible window.
  const barriers = Array.from({ length: gateCount }, (_, i) => {
    const index = Math.min(i + 1, samples.length - 1);
    const delta = samples[index] - samples[Math.max(0, index - 1)];
    return delta < 0 ? 0 : delta > 0 ? 2 : 1;
  });
  useEffect(() => {
    if (!raceMode || !session.deadline || done) return;
    function tick() {
      const time = Date.now();
      setNow(time);
      if (time >= session.deadline) {
        setSession((s) =>
          s.deadline === session.deadline && s.actions.length === round
            ? {
                ...s,
                actions: [...s.actions, "wait"],
                timedOut: [...s.timedOut, round],
                gate: 0,
                deadline: 0,
              }
            : s,
        );
      }
    }
    tick();
    const timer = window.setInterval(tick, 100);
    return () => window.clearInterval(timer);
  }, [session.deadline, done, round]);
  function runGate(lane: number) {
    const gate = session.gate;
    setSession((s) => {
      if (
        !s.deadline ||
        Date.now() >= s.deadline ||
        s.actions.length !== round ||
        s.gate !== gate ||
        gate >= gateCount
      )
        return s;
      if (lane === barriers[gate]) return { ...s, deadline: s.deadline - 2000 };
      return { ...s, gate: gate + 1 };
    });
  }
  function choose(action: Action, time: number) {
    if (time - lastClick.current < 500) return;
    lastClick.current = time;
    setSession((s) =>
      s.clue &&
      s.actions.length === round &&
      round < 2 &&
      (!raceMode || (s.gate === gateCount && Date.now() < s.deadline))
        ? { ...s, actions: [...s.actions, action], gate: 0, deadline: 0 }
        : s,
    );
  }
  async function share() {
    const url = new URL(
      "/hand/?case=" + hand.id + (raceMode ? "&mode=race" : ""),
      location.origin,
    ).href;
    try {
      if (navigator.share)
        await navigator.share({
          title: "Market Hand｜週末のApple",
          text:
            "私は「" +
            clueName[session.clue!] +
            "」をめくった。あなたならどの1枚？",
          url,
        });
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
          {!started
            ? raceMode
              ? "週末の障害物レース"
              : "週末のApple"
            : done
              ? "ショーダウン"
              : names[round]}
        </h1>
        {!started ? (
          <>
            <p className="lead">
              土曜の市場で、Apple株トークンを買う？
              <br />
              3枚の手がかりから、見られるのは1枚。100チップでbotと勝負。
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
              {raceMode ? "レースの手札を選ぶ　→" : "1ハンド遊ぶ　→"}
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
            <div className="price-strip">
              <div>
                <small>プールAの約定価格</small>
                <strong>{usd(view.last.price)}</strong>
                <small>区間開始 {usd(windowAt(phase - 1).last.price)}</small>
              </div>
              <Chart
                prices={[
                  windowAt(phase - 1).last.price,
                  ...view.series.map((t) => t.price),
                ]}
              />
            </div>
            {!done && (
              <section className="reading">
                <h2>{session.clue ? "あなたの手札" : "どの1枚をめくる？"}</h2>
                <p className="stamp">
                  10:50 UTC の手がかり。選んだ1枚で最後まで勝負します。
                </p>
                <div className="clue-deck">
                  {clues.map((c, i) => (
                    <button
                      key={c}
                      className={
                        "clue " + (session.clue === c ? "face" : "back")
                      }
                      aria-pressed={session.clue === c}
                      disabled={session.clue !== null}
                      onClick={() =>
                        setSession((s) => (s.clue ? s : { ...s, clue: c }))
                      }
                    >
                      <span aria-hidden="true">{["♣", "♦", "♠"][i]}</span>
                      {clueName[c]}
                    </button>
                  ))}
                </div>
                {session.clue && (
                  <p className="readout" role="status">
                    {clueText(session.clue)}
                  </p>
                )}
              </section>
            )}
            {raceMode && !done && session.clue && (
              <section className="race-course" aria-label="障害物コース">
                <h2>
                  第{round + 1}走{" "}
                  <span>
                    {session.deadline
                      ? `残り ${Math.max(0, Math.ceil((session.deadline - now) / 1000))}秒`
                      : "12秒"}
                  </span>
                </h2>
                {session.timedOut.includes(round - 1) && (
                  <p>前の区間は時間切れで「様子を見る」になりました。</p>
                )}
                {!session.deadline ? (
                  <>
                    <p>
                      この区間の値動きで柵の位置が決まります（下落は左、横ばいは中央、上昇は右）。空いたレーンを3回タップして、時間内に売買を決めよう。柵にぶつかると2秒減り、時間切れは「様子を見る」。
                    </p>
                    <button
                      className="gold"
                      onClick={() => {
                        const start = Date.now();
                        setNow(start);
                        setSession((s) =>
                          s.deadline
                            ? s
                            : { ...s, deadline: start + raceDuration },
                        );
                      }}
                    >
                      第{round + 1}走スタート
                    </button>
                  </>
                ) : session.gate < gateCount ? (
                  <>
                    <p>
                      ハードル {session.gate + 1} / {gateCount}
                      　·　空いたレーンへ
                    </p>
                    <div className="race-lanes">
                      {["左", "中央", "右"].map((label, lane) => (
                        <button
                          key={lane}
                          onClick={() => runGate(lane)}
                          className={
                            lane === barriers[session.gate] ? "blocked" : ""
                          }
                        >
                          <b aria-hidden="true">
                            {lane === barriers[session.gate] ? "▥" : "↑"}
                          </b>
                          {label} ·{" "}
                          {lane === barriers[session.gate] ? "柵" : "通路"}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p role="status">突破！ 残り時間で売買を決めよう。</p>
                )}
              </section>
            )}
            {!done ? (
              <>
                <p className="position">
                  手持ち {result.player.cash.toFixed(2)} チップ　／　保有{" "}
                  {result.player.units.toFixed(4)} AAPLx
                </p>
                <div className="choices">
                  <button
                    className="gold"
                    disabled={
                      !session.clue || (raceMode && session.gate < gateCount)
                    }
                    onClick={(e) => choose(allowed(result.player), e.timeStamp)}
                  >
                    {actionLabel[allowed(result.player)]}
                  </button>
                  <button
                    disabled={
                      !session.clue || (raceMode && session.gate < gateCount)
                    }
                    onClick={(e) => choose("wait", e.timeStamp)}
                  >
                    様子を見る
                  </button>
                </div>
                <small>あなたの決定後、次の約定で仮想売買します。</small>
              </>
            ) : (
              <>
                {raceMode && (
                  <p>
                    時間内に判断できた区間　{2 - session.timedOut.length} / 2
                  </p>
                )}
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
                <section className="reading">
                  <h2>お互いの手札</h2>
                  <p>
                    あなたは「{clueName[session.clue!]}
                    」、botは「価格の鮮度」を選びました。
                  </p>
                  <p className="readout">{clueText(session.clue!)}</p>
                  <h3>他の2枚もめくってみる？</h3>
                  {clues
                    .filter((c) => c !== session.clue)
                    .map((c) => (
                      <div key={c}>
                        <button
                          aria-expanded={opened.includes(c)}
                          onClick={() =>
                            setOpened((list) =>
                              list.includes(c)
                                ? list.filter((x) => x !== c)
                                : [...list, c],
                            )
                          }
                        >
                          {clueName[c]}
                        </button>
                        {opened.includes(c) && <p>{clueText(c)}</p>}
                      </div>
                    ))}
                </section>
                <details>
                  <summary>botの手と、答え合わせの約定を見る</summary>
                  <p>
                    botの手札はフロップ時点の鮮度。両プールの最終約定が120秒以内のハンドだけ参加し、直前の区間より価格が上がれば10チップ購入。保有中に下がれば全売却。ほかは待機します。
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
                    setOpened([]);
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
        <a href={raceMode ? "/hand/" : "/hand/?mode=race"}>
          {raceMode ? "通常のハンドへ" : "障害物レースを遊ぶ"}
        </a>{" "}
        · Market data by <a href="https://www.coingecko.com/">CoinGecko</a> ·
        Solana の過去の約定
      </aside>
    </main>
  );
}
