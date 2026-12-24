"use client";

import {
  BookOpen,
  Download,
  Info,
  Lightbulb,
  type LucideIcon,
  Mail,
  Menu,
  X,
} from "lucide-react";
import { type MouseEvent, type ReactNode, useRef } from "react";

import { isInstalledApp } from "@/client/installed-app";
import { oneTabAtATime, SIGN_IN_LOCK } from "@/client/one-tab-at-a-time";
import { useOnPhone } from "@/client/use-on-phone";
import { hashOf, type PracticeScreen } from "@/domain/practice-address";
import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";

// The side menu of the student's pages. It's the browser's own dialog, which
// keeps the focus inside, closes with Escape or the phone's back button, and
// adds no code to what phones keep.
//
// Its pages are screens of the practice app (domain/practice-address.ts), so
// they open offline, and before anyone signs in. The links are plain ones
// with the whole address: from the practice app they only change the hash,
// and from the sign-in page they open it as a new page, as everything that
// moves between the two does (ADR 005).

type Page = { screen: PracticeScreen; icon: LucideIcon; title: string };

const text = ar.practice;

/**
 * Follows a link of the menu from the sign-in page once no student is being
 * signed in or out. Leaving in the middle could end the session on the
 * server while the phone still names its student, so the next one to pick up
 * the phone would see their practice.
 */
function followAfterSignIn(event: MouseEvent<HTMLAnchorElement>) {
  const { href, pathname } = event.currentTarget;
  // Within the practice app, only the screen changes.
  if (pathname === window.location.pathname) return;
  // A new tab leaves this page open.
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  void oneTabAtATime(SIGN_IN_LOCK, async () => window.location.assign(href));
}

export function SideMenu({
  hasContact,
  account,
}: {
  hasContact: boolean;
  account?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Known only in the browser; the built page has the link.
  const installed = useOnPhone(isInstalledApp, false);

  const pages: Page[] = [
    {
      screen: { kind: "subjects" },
      icon: BookOpen,
      title: text.subjects.title,
    },
    { screen: { kind: "guide" }, icon: Lightbulb, title: text.guide.title },
  ];
  if (!installed) {
    pages.push({
      screen: { kind: "install" },
      icon: Download,
      title: text.install.title,
    });
  }
  pages.push({
    screen: { kind: "about" },
    icon: Info,
    title: text.about.title,
  });
  if (hasContact) {
    pages.push({
      screen: { kind: "contact" },
      icon: Mail,
      title: text.contact.title,
    });
  }

  return (
    <>
      <Button
        variant="ghost"
        aria-haspopup="dialog"
        aria-label={ar.menu.open}
        className="size-11"
        onClick={() => dialog.current?.showModal()}
      >
        <Menu aria-hidden="true" className="size-6" />
      </Button>
      <dialog
        ref={dialog}
        aria-label={ar.menu.title}
        className="fixed inset-y-0 start-auto end-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-background text-foreground shadow-xl backdrop:bg-black/40 motion-safe:open:animate-in motion-safe:open:duration-200 motion-safe:open:slide-in-from-end"
        // A tap outside the panel lands on the dialog itself; one on a link
        // follows it, and the menu has done its work.
        onClick={(event) => {
          const target = event.target as Element;
          if (target === dialog.current || target.closest("a")) {
            dialog.current?.close();
          }
        }}
      >
        <div className="flex min-h-full flex-col">
          <div className="flex h-12 shrink-0 items-center justify-between border-b ps-6 pe-4">
            <h2 className="text-lg font-bold">{ar.menu.title}</h2>
            <Button
              variant="ghost"
              aria-label={ar.menu.close}
              className="size-11"
              onClick={() => dialog.current?.close()}
            >
              <X aria-hidden="true" className="size-6" />
            </Button>
          </div>
          <nav aria-label={ar.menu.title}>
            <ul className="flex flex-col p-3">
              {pages.map(({ screen, icon: Icon, title }) => (
                <li key={screen.kind}>
                  <a
                    href={`/practice${hashOf(screen)}`}
                    onClick={followAfterSignIn}
                    className="flex min-h-12 items-center gap-3 rounded-lg px-3 font-medium hover:bg-muted"
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {account && <div className="mt-auto border-t p-3">{account}</div>}
        </div>
      </dialog>
    </>
  );
}
