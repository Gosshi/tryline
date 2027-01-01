"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { AuthModal } from "@/components/auth-modal";
import { HEADER_COMPETITIONS } from "@/components/competition-nav-dropdown";
import { NoteIcon } from "@/components/icons/note-icon";
import { XIcon } from "@/components/icons/x-icon";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import { TrackedLink } from "@/components/tracked-link";
import { UserMenu } from "@/components/user-menu";
import { getClientUserState, type ClientUserState } from "@/lib/auth/client";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";
import { getCompetitionFamilyColor } from "@/lib/format/competition";

import type { TeamOption } from "@/components/team-picker";

type MobileHeaderMenuProps = {
  allTeams: TeamOption[];
};

const SIGNED_OUT_STATE: ClientUserState = {
  favoriteTeamSlugs: [],
  isPremium: false,
  spoilerGuardEnabled: false,
  user: null,
};

function MenuIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function NotificationQueryOpen({
  onOpen,
}: {
  onOpen: (open: boolean) => void;
}) {
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams?.get("notifications") === "open") {
      onOpen(true);
    }
  }, [onOpen, searchParams]);

  return null;
}

export function MobileHeaderMenu({ allTeams }: MobileHeaderMenuProps) {
  const [showAuth, setShowAuth] = useState(false);
  const [isCompetitionsOpen, setIsCompetitionsOpen] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [userState, setUserState] = useState<ClientUserState>(SIGNED_OUT_STATE);

  useEffect(() => {
    let active = true;

    void getClientUserState()
      .then((state) => {
        if (active) {
          setUserState(state);
        }
      })
      .catch(() => {
        if (active) {
          setUserState(SIGNED_OUT_STATE);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  function closeMenu() {
    setIsOpen(false);
    setIsCompetitionsOpen(false);
  }

  return (
    <>
      <Suspense fallback={null}>
        <NotificationQueryOpen onOpen={setIsOpen} />
      </Suspense>
      {showAuth && (
        <AuthModal
          intent="login"
          onClose={() => {
            setShowAuth(false);
          }}
        />
      )}

      <button
        aria-controls="mobile-site-menu"
        aria-expanded={isOpen}
        aria-label={isOpen ? "メニューを閉じる" : "メニューを開く"}
        className="min-h-11 min-w-11 rounded-full border border-[var(--color-rule)] p-2 text-[var(--color-ink)] transition-colors hover:bg-[var(--color-panel)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] md:hidden"
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        {isOpen ? <CloseIcon /> : <MenuIcon />}
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 transition-opacity md:hidden"
          onClick={closeMenu}
        >
          <div
            className="absolute inset-x-0 top-14 border-t border-[var(--color-rule)] bg-background shadow-[var(--shadow)]"
            onClick={(event) => event.stopPropagation()}
          >
            <nav
              aria-label="モバイルナビゲーション"
              className="px-4 py-2"
              id="mobile-site-menu"
            >
              <SpoilerGuardToggle location="mobile_menu" className="my-2 w-full justify-between" />
              <ul className="flex flex-col">
                <li>
                  <Link
                    className="block min-h-[44px] px-2 py-3 text-sm font-medium text-[var(--color-ink)]"
                    href="/"
                    onClick={closeMenu}
                  >
                    試合
                  </Link>
                </li>
                <li>
                  <button
                    aria-expanded={isCompetitionsOpen}
                    className="flex min-h-[44px] w-full items-center justify-between px-2 py-3 text-left text-sm font-medium text-[var(--color-ink)]"
                    onClick={() => setIsCompetitionsOpen((current) => !current)}
                    type="button"
                  >
                    <span>大会</span>
                    <span
                      aria-hidden="true"
                      className="text-xs text-[var(--color-ink-muted)]"
                    >
                      {isCompetitionsOpen ? "▴" : "▾"}
                    </span>
                  </button>
                  {isCompetitionsOpen && (
                    <ul className="pb-2">
                      {HEADER_COMPETITIONS.map((competition) => (
                        <li key={competition.href}>
                          <Link
                            className="block min-h-[44px] border-l-[3px] px-4 py-3 text-sm text-[var(--color-ink-muted)]"
                            href={competition.href}
                            onClick={closeMenu}
                            style={{
                              borderLeftColor: getCompetitionFamilyColor(
                                competition.family,
                              ),
                            }}
                          >
                            {competition.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
                <li>
                  <Link
                    className="block min-h-[44px] px-2 py-3 text-sm font-medium text-[var(--color-ink)]"
                    href="/calendar"
                    onClick={closeMenu}
                  >
                    カレンダー
                  </Link>
                </li>
                {PREMIUM_SALES_ENABLED && !userState.user && (
                  <li>
                    <TrackedLink
                      analytics={{
                        cta_id: "mobile_header_pricing",
                        cta_location: "site_header_mobile",
                        destination: "pricing",
                        label: "料金",
                      }}
                      className="block min-h-[44px] px-2 py-3 text-sm font-medium text-[var(--color-ink)]"
                      href="/pricing"
                      onClick={closeMenu}
                    >
                      料金
                    </TrackedLink>
                  </li>
                )}
                <li>
                  <a
                    aria-label="X (Twitter) @tryline_rugbyjp"
                    className="flex min-h-[44px] items-center gap-2 px-2 py-3 text-sm font-medium text-[var(--color-ink)]"
                    href="https://x.com/tryline_rugbyjp"
                    onClick={closeMenu}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <XIcon className="h-4 w-4" />
                    @tryline_rugbyjp
                  </a>
                </li>
                <li>
                  <a
                    aria-label="note @tryline_rugbyjp"
                    className="flex min-h-[44px] items-center gap-2 px-2 py-3 text-sm font-medium text-[var(--color-ink)]"
                    href="https://note.com/tryline_rugbyjp"
                    onClick={closeMenu}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <NoteIcon className="h-4 w-12" />
                    @tryline_rugbyjp
                  </a>
                </li>
              </ul>

              <div className="mt-2 border-t border-[var(--color-rule)] pt-2">
                {userState.user ? (
                  <UserMenu
                    allTeams={allTeams}
                    favoriteTeamSlugs={userState.favoriteTeamSlugs}
                    initialSpoilerGuard={userState.spoilerGuardEnabled}
                    isPremium={userState.isPremium}
                    user={userState.user}
                  />
                ) : (
                  <button
                    className="block min-h-[44px] w-full px-2 py-3 text-left text-sm font-medium text-[var(--color-ink)]"
                    onClick={() => {
                      closeMenu();
                      setShowAuth(true);
                    }}
                    type="button"
                  >
                    ログイン
                  </button>
                )}
              </div>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
