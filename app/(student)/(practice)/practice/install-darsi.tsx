"use client";

import { Download } from "lucide-react";

import { install, useInstallOffer } from "@/client/install-offer";
import { mobileSystem } from "@/client/installed-app";
import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";

const text = ar.practice.install;

/**
 * The way to install Darsi on this phone: a button that opens the phone's
 * install window where the browser offers it (client/install-offer.ts), the
 * written steps where it doesn't. Undefined on a computer without an offer:
 * there's nothing to do there.
 */
export function useWayToInstall() {
  const offer = useInstallOffer();
  const system = mobileSystem();
  if (offer === "accepted") {
    return (
      <>
        <p role="status">{text.accepted}</p>
        {system && <p>{text.toHomeScreen}</p>}
      </>
    );
  }
  if (offer === "none" && system === undefined) return undefined;
  return (
    <>
      {offer === "offered" ? (
        <Button
          size="lg"
          variant="outline"
          className="h-12 text-base"
          onClick={() => void install()}
        >
          <Download aria-hidden="true" className="size-5" />
          {text.button}
        </Button>
      ) : (
        <p>{system && text.steps[system]}</p>
      )}
      <p>{text.online}</p>
    </>
  );
}
