# 変更後の確認

- CLI を変更したら `cd sample` で `bun test test`。カタログや CLI の表示変更は `bun run api show simple-price` または変更対象の ID で確認する。
- Web を変更したら `cd sample-app` で `bun run test`、`bun run lint`、`bun run build`。ビルドに `tsc -b` が含まれる。
- 共有カタログの変更は両パッケージの確認を実行する。上の確認には API キーや実 API 呼び出しは不要。
- Web API の手動確認には `bun run dev` を使う。 `bun run preview` で確認できるのは静的ビルド。
