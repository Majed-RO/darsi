import type { ReactNode } from "react";

import { ar } from "@/messages/ar";

import { SideMenu } from "./side-menu";

/**
 * The header of the student's pages, the same in the browser and in the
 * installed app, which has no bar of the browser's: Darsi's icon and name,
 * and the button that opens the side menu. It scrolls away with the page, so
 * a small phone keeps its room for the question.
 */
export function AppHeader({
  hasContact,
  account,
  children,
}: {
  /** Whether there's a contact page to link to. */
  hasContact: boolean;
  /** The end of the menu: who is signed in, and the way out. */
  account?: ReactNode;
  /** A line under the bar. */
  children?: ReactNode;
}) {
  return (
    <header>
      <div className="border-b">
        <div className="mx-auto flex h-12 w-full max-w-md items-center justify-between ps-6 pe-4">
          <p className="flex items-center gap-2 text-lg font-bold">
            {/* Kept on the phone with the app, so it shows offline; Next.js's
                Image would ask the server for another copy. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/icon-192.png"
              alt=""
              width={28}
              height={28}
              className="rounded-md"
            />
            {ar.app.name}
          </p>
          <SideMenu hasContact={hasContact} account={account} />
        </div>
      </div>
      {children && (
        <div className="mx-auto w-full max-w-md px-6 pt-2">{children}</div>
      )}
    </header>
  );
}
