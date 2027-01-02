import { getIosAppStoreUrl, type IosAppCtaSurface } from "@/lib/ios-app";

type IosAppCtaProps = {
  as?: "h2" | "h3";
  surface: IosAppCtaSurface;
};

export function IosAppCta({ as: Heading = "h2", surface }: IosAppCtaProps) {
  return (
    <section className="border-t border-[var(--color-ink)] pt-3">
      <Heading
        className={`font-heading font-extrabold text-[var(--color-ink)] ${Heading === "h2" ? "text-2xl" : "text-xl"}`}
      >
        iPhoneに知らせる
      </Heading>
      <p className="mt-1 text-[15px] leading-7">
        気になる試合の前に、iPhoneアプリから通知します。
      </p>
      <a
        className="mt-3 inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-5 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        href={getIosAppStoreUrl(surface)}
      >
        アプリを入れる
      </a>
    </section>
  );
}
