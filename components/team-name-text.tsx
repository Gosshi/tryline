import { Fragment } from "react";

/** リーグワンの長い名前は、愛称や地名の前で折り返す。 */
const BREAK_BEFORE =
  /(?=ワイルドナイツ|スピアーズ|船橋・|サンゴリアス|スティーラーズ|ブレイブルーパス|イーグルス|ダイナボアーズ|ブラックラムズ|ヴェルブリッツ|ブルーレヴズ|D-Rocks|ホンダ|武蔵|東京$)/;

export function TeamNameText({ name }: { name: string }) {
  return (
    <span className="min-w-0 max-w-full [overflow-wrap:anywhere] [word-break:keep-all]">
      {name.split(BREAK_BEFORE).map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </span>
  );
}
