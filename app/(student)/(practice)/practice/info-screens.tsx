"use client";

import { useInstallOffer } from "@/client/install-offer";
import { isInstalledApp } from "@/client/installed-app";
import { hashOf, type InfoPage } from "@/domain/practice-address";
import { ar } from "@/messages/ar";
import { CodeText } from "@/ui/code-text";

import { GuideScreen } from "./guide-screen";
import { useWayToInstall } from "./install-darsi";
import { BackLink, ScreenTitle } from "./screen-parts";

/**
 * A page about Darsi itself, opened from the side menu. It's the same for
 * everyone, so it opens before anyone signs in too.
 */
export function InfoScreen({
  page,
  signedIn,
  contactEmail,
  version,
}: {
  page: InfoPage;
  signedIn: boolean;
  contactEmail: string | undefined;
  version: string;
}) {
  return (
    <>
      <BackLink href={hashOf({ kind: "subjects" })}>
        {signedIn ? ar.practice.subjects.title : ar.practice.title}
      </BackLink>
      {page === "guide" && <GuideScreen />}
      {page === "install" && <InstallScreen />}
      {page === "about" && <AboutScreen version={version} />}
      {page === "contact" && contactEmail && (
        <ContactScreen email={contactEmail} />
      )}
    </>
  );
}

function InstallScreen() {
  const text = ar.practice.install;
  const offer = useInstallOffer();
  const way = useWayToInstall();
  return (
    <>
      <ScreenTitle>{text.title}</ScreenTitle>
      {isInstalledApp() ? (
        <p>{text.installed}</p>
      ) : (
        <div className="flex flex-col gap-4 leading-relaxed">
          {/* Once the student agreed, `way` says it. */}
          {offer !== "accepted" && <p>{text.about}</p>}
          {way ?? <p>{text.onComputer}</p>}
        </div>
      )}
    </>
  );
}

function AboutScreen({ version }: { version: string }) {
  const text = ar.practice.about;
  return (
    <>
      <ScreenTitle>{text.title}</ScreenTitle>
      <div className="flex flex-col gap-4 leading-relaxed">
        {text.lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {/* Which version this phone runs: a new one takes an opening or two. */}
        <p className="text-sm text-muted-foreground">
          <span className="me-1">{text.version}</span>
          <CodeText value={version} />
        </p>
      </div>
    </>
  );
}

function ContactScreen({ email }: { email: string }) {
  const text = ar.practice.contact;
  return (
    <>
      <ScreenTitle>{text.title}</ScreenTitle>
      <div className="flex flex-col gap-4 leading-relaxed">
        <p>{text.about}</p>
        <a
          href={`mailto:${email}`}
          dir="ltr"
          // Long addresses break rather than leave a small screen.
          className="self-start font-medium break-all underline underline-offset-4"
        >
          {email}
        </a>
        <p className="text-sm text-muted-foreground">{text.pin}</p>
      </div>
    </>
  );
}
