type ImageFont = {
  data: ArrayBuffer;
  name: string;
  style: "normal";
  weight: 700;
};

/**
 * 画像に使う文字だけを含む太字フォントを Google Fonts から読む。
 * 読めないときは null を返し、画像生成側の標準フォントに任せる。
 */
export async function loadGoogleFont(
  family: string,
  text: string,
): Promise<ImageFont | null> {
  const characters = [...new Set(text)].sort().join("");

  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@700&text=${encodeURIComponent(characters)}`,
      { cache: "force-cache" },
    ).then((response) => (response.ok ? response.text() : ""));
    const url = css.match(
      /src: url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\) format\('(?:opentype|truetype)'\)/,
    )?.[1];
    if (!url) return null;

    const response = await fetch(url, { cache: "force-cache" });
    if (!response.ok) return null;

    return {
      data: await response.arrayBuffer(),
      name: family,
      style: "normal",
      weight: 700,
    };
  } catch {
    return null;
  }
}
