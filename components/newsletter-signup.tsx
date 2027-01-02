"use client";

import { useEffect, useRef, useState } from "react";

import {
  trackNewsletterResult,
  trackNewsletterSubmit,
  trackNewsletterView,
  type NewsletterSource,
} from "@/lib/analytics";

type NewsletterSignupProps = {
  /** ほかの案内と並べるときは、見出しを 1 段下げて線を細くする。 */
  nested?: boolean;
  source: NewsletterSource;
};

export function NewsletterSignup({
  nested = false,
  source,
}: NewsletterSignupProps) {
  const Heading = nested ? "h3" : "h2";
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const hasTrackedView = useRef(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (
          !entry?.isIntersecting ||
          entry.intersectionRatio < 0.5 ||
          hasTrackedView.current
        ) {
          return;
        }

        hasTrackedView.current = true;
        trackNewsletterView({ entry_surface: source });
        observer.disconnect();
      },
      { threshold: 0.5 },
    );
    observer.observe(section);

    return () => observer.disconnect();
  }, [source]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    trackNewsletterSubmit({ entry_surface: source });
    setMessage("");

    try {
      const response = await fetch("/api/newsletter/subscribe", {
        body: JSON.stringify({ email, source }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      if (response.status === 429) {
        setMessage("しばらくしてから、もう一度お試しください。");
        trackNewsletterResult({
          entry_surface: source,
          status: "rate_limited",
        });
      } else if (!response.ok) {
        setMessage(
          "登録を受け付けられませんでした。入力内容を確認してください。",
        );
        trackNewsletterResult({ entry_surface: source, status: "error" });
      } else {
        setEmail("");
        setMessage(
          "必要な手続きをメールでお知らせします。受信箱をご確認ください。",
        );
        trackNewsletterResult({ entry_surface: source, status: "ok" });
      }
    } catch {
      setMessage(
        "通信に失敗しました。しばらくしてから、もう一度お試しください。",
      );
      trackNewsletterResult({ entry_surface: source, status: "network_error" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      className={`border-[var(--color-ink)] pt-3 ${
        nested ? "border-t" : "border-t-[3px] [border-top-style:double]"
      }`}
      id="newsletter-signup"
      ref={sectionRef}
    >
      <Heading
        className={`font-heading font-extrabold text-[var(--color-ink)] ${nested ? "text-xl" : "text-2xl"}`}
      >
        週に1回、まとめて届く
      </Heading>
      <p className="mt-1 text-[15px] leading-7">
        注目試合の日程と、公開した日本語レビューをメールで送ります。
      </p>
      <form
        className="mt-3 flex max-w-2xl flex-col gap-2 sm:flex-row"
        onSubmit={onSubmit}
      >
        <label className="sr-only" htmlFor={`newsletter-email-${source}`}>
          メールアドレス
        </label>
        <input
          autoComplete="email"
          className="min-h-11 min-w-0 flex-1 border border-[var(--color-ink)] bg-card px-4 py-2 text-base text-[var(--color-ink)] outline-none transition-colors placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-accent)]"
          id={`newsletter-email-${source}`}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
          type="email"
          value={email}
        />
        <button
          className="min-h-11 rounded-full bg-[var(--color-accent)] px-6 py-2 text-sm font-bold text-white transition-colors hover:bg-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-60"
          disabled={submitting}
          type="submit"
        >
          {submitting ? "送信中…" : "無料で受け取る"}
        </button>
      </form>
      <p
        aria-live="polite"
        className="mt-2 text-xs text-[var(--color-ink-muted)]"
      >
        {message || "登録後、確認メールのリンクを開くと配信が始まります。"}
      </p>
    </section>
  );
}
