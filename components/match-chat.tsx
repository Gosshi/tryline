"use client";

import { useEffect, useRef, useState } from "react";

import { Paywall } from "@/components/paywall";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";

type Message = {
  content: string;
  role: "user" | "assistant";
};

type MatchChatProps = {
  hasFreeQuestion: boolean | null;
  isFinished?: boolean;
  isLoggedIn: boolean | null;
  isPremium: boolean | null;
  isSample?: boolean;
  matchId: string;
};

/** 試合後は結果について、試合前は見どころについて聞く。 */
const SAMPLE_QUESTIONS = [
  "この試合の得点の流れを教えて",
  "両チームの試合内容の違いは？",
  "この結果は次の試合にどうつながる？",
];
const PRE_MATCH_QUESTIONS = [
  "この試合の見どころは？",
  "両チームの最近の試合結果は？",
];
const QUESTION_CLASS =
  "inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-4 py-2 text-left text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

function MatchChatPanel({
  disabled = false,
  isFinished,
  matchId,
  onFreeQuestionUsed,
}: {
  disabled?: boolean;
  isFinished: boolean;
  matchId: string;
  onFreeQuestionUsed?: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isAtBottomRef = useRef(true);

  function scrollToBottom() {
    const element = containerRef.current;

    if (!element || !isAtBottomRef.current) {
      return;
    }

    requestAnimationFrame(() => {
      const currentElement = containerRef.current;

      if (!currentElement || !isAtBottomRef.current) {
        return;
      }

      currentElement.scrollTop = currentElement.scrollHeight;
    });
  }

  async function send() {
    const message = input.trim();

    if (!message || streaming) {
      return;
    }

    setInput("");
    setError(null);
    const nextMessages: Message[] = [
      ...messages,
      { content: message, role: "user" },
      { content: "", role: "assistant" },
    ];

    setMessages(nextMessages);
    scrollToBottom();
    setStreaming(true);

    let assistantContent = "";

    try {
      const response = await fetch(`/api/chat/${matchId}`, {
        body: JSON.stringify({
          history: nextMessages
            .slice(0, -2)
            .map(({ content, role }) => ({ content, role })),
          message,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        if (data.error === "free_question_used") {
          onFreeQuestionUsed?.();
          setError("1問使用済みです。続きは Premium でご利用ください。");
          return;
        }

        setError(
          data.error === "daily_limit_exceeded"
            ? "1 日のメッセージ上限（30 件）に達しました。明日またご利用ください。"
            : "エラーが発生しました。",
        );
        return;
      }

      const reader = response.body?.getReader();

      if (!reader) {
        setError("通信エラーが発生しました。");
        return;
      }

      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        for (const line of decoder.decode(value).split("\n")) {
          if (!line.startsWith("data: ")) {
            continue;
          }

          const data = JSON.parse(line.slice(6)) as {
            delta?: string;
            done?: boolean;
            error?: string;
          };

          if (data.error) {
            setError("エラーが発生しました。");
          }

          if (data.delta) {
            assistantContent += data.delta;
            setMessages((previous) => {
              const next = [...previous];
              next[next.length - 1] = {
                content: assistantContent,
                role: "assistant",
              };
              return next;
            });
            scrollToBottom();
          }

          if (data.done) {
            // Conversation history is intentionally kept only in React state.
            onFreeQuestionUsed?.();
          }
        }
      }
    } catch {
      setError("通信エラーが発生しました。");
    } finally {
      setStreaming(false);
      scrollToBottom();
    }
  }

  return (
    <div className="space-y-4">
      {messages.length === 0 && !disabled && (
        <div className="flex flex-wrap gap-2">
          {(isFinished ? SAMPLE_QUESTIONS : PRE_MATCH_QUESTIONS).map((question) => (
            <button
              className={QUESTION_CLASS}
              key={question}
              onClick={() => {
                setInput(question);
                inputRef.current?.focus();
              }}
              type="button"
            >
              {question}
            </button>
          ))}
        </div>
      )}
      {messages.length > 0 && (
        <div
          className="max-h-[420px] space-y-3 overflow-y-auto border border-[var(--color-rule)] bg-card p-4"
          onScroll={() => {
            const element = containerRef.current;

            if (!element) {
              return;
            }

            isAtBottomRef.current =
              element.scrollHeight - element.scrollTop - element.clientHeight <
              40;
          }}
          ref={containerRef}
        >
          {messages.map((message, index) => (
            <div
              className={
                message.role === "user"
                  ? "ml-auto max-w-[86%] whitespace-pre-wrap bg-[var(--color-panel)] px-3 py-2 text-[15px]"
                  : "max-w-[86%] whitespace-pre-wrap text-[15px] leading-7"
              }
              key={`${message.role}-${index}`}
            >
              {message.content}
              {streaming &&
                index === messages.length - 1 &&
                message.role === "assistant" && (
                  <span className="ml-1 inline-block h-4 w-0.5 animate-pulse bg-[var(--color-ink-muted)] align-text-bottom" />
                )}
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-[var(--color-accent)]">{error}</p>}

      <div className="flex flex-col gap-2 sm:flex-row">
        <textarea
          className="min-h-11 flex-1 resize-y border border-[var(--color-ink)] bg-card px-3 py-2 text-base placeholder:text-[var(--color-ink-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          disabled={disabled || streaming}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              void send();
            }
          }}
          placeholder="この試合について質問する..."
          ref={inputRef}
          rows={2}
          value={input}
        />
        <button
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-[var(--color-accent)] px-6 text-sm font-bold text-white transition-colors hover:bg-[var(--color-ink)] disabled:opacity-50"
          disabled={disabled || streaming || !input.trim()}
          onClick={() => void send()}
          type="button"
        >
          送信
        </button>
      </div>
    </div>
  );
}

export function MatchChat({
  hasFreeQuestion: initialHasFreeQuestion,
  isFinished = true,
  isLoggedIn,
  isPremium,
  isSample = false,
  matchId,
}: MatchChatProps) {
  const [hasFreeQuestion, setHasFreeQuestion] = useState<boolean | null>(
    initialHasFreeQuestion,
  );

  useEffect(() => {
    setHasFreeQuestion(initialHasFreeQuestion);
  }, [initialHasFreeQuestion]);

  return (
    <section className="border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]">
      <h2 className="font-heading text-2xl font-extrabold text-[var(--color-ink)]">
        この試合について質問する
      </h2>
      <p className="mb-4 mt-1 max-w-[42em] text-[15px] leading-7">
        試合データと公開レビューをもとに、AIが答えます。記録にないことや試合外の情報は確認できません。
      </p>

      {isPremium ? (
        <MatchChatPanel isFinished={isFinished} matchId={matchId} />
      ) : isPremium === null || hasFreeQuestion === null ? (
        <div className="h-24 animate-pulse bg-[var(--color-panel)]" />
      ) : !isLoggedIn ? (
        <>
          <div className="flex flex-wrap gap-2">
            {(isFinished ? SAMPLE_QUESTIONS : PRE_MATCH_QUESTIONS).map((question) => (
              <a className={QUESTION_CLASS} href="/auth/login" key={question}>
                {question}
              </a>
            ))}
          </div>
          <p className="mt-3 text-[13px] text-[var(--color-ink-muted)]">
            <a
              className="inline-flex min-h-11 items-center font-bold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-accent)]"
              href="/auth/login"
            >
              ログイン
            </a>
            すると1問まで無料で試せます。
          </p>
        </>
      ) : hasFreeQuestion ? (
        <>
          <p className="mb-3 text-sm font-bold">この試合1問まで無料</p>
          <MatchChatPanel
            isFinished={isFinished}
            matchId={matchId}
            onFreeQuestionUsed={() => setHasFreeQuestion(false)}
          />
        </>
      ) : (
        <>
          <p className="mb-3 text-sm font-bold">
            {PREMIUM_SALES_ENABLED
              ? "1問使用済み。続きは Premium で"
              : "この試合で質問できるのは1問までです。"}
          </p>
          {PREMIUM_SALES_ENABLED ? (
            <Paywall
              contentType="chat"
              isPremium={false}
              isSample={isSample}
              matchId={matchId}
              viewerType={isLoggedIn ? "free" : "anonymous"}
            >
              <MatchChatPanel disabled isFinished={isFinished} matchId={matchId} />
            </Paywall>
          ) : (
            <MatchChatPanel disabled isFinished={isFinished} matchId={matchId} />
          )}
        </>
      )}
    </section>
  );
}
