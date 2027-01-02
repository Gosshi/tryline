import { Fragment } from "react";

/** 長い大会名を言葉の切れ目だけで折り返す。親に word-break: keep-all を付けて使う。 */
export function CompetitionTitle({ name }: { name: string }) {
  return name
    .split(/(?<=[^ザ]・|ラグビー(?!・)|ネーションズ)/)
    .map((part, index) => (
      <Fragment key={index}>
        {index > 0 && <wbr />}
        {part}
      </Fragment>
    ));
}
