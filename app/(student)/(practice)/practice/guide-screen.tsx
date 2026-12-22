import { ChevronDown } from "lucide-react";

import { hashOf } from "@/domain/practice-address";
import { ar } from "@/messages/ar";

import { BackLink, ScreenTitle } from "./screen-parts";

/** How learning in Darsi works: one page for every subject, and for any time. */
export function GuideScreen() {
  const text = ar.practice.guide;
  return (
    <>
      <BackLink href={hashOf({ kind: "subjects" })}>
        {ar.practice.subjects.title}
      </BackLink>
      <ScreenTitle>{text.title}</ScreenTitle>
      <section aria-labelledby="guide-ideas" className="flex flex-col gap-2">
        <h2 id="guide-ideas" className="text-xl font-bold">
          {text.ideas.title}
        </h2>
        <Texts items={text.ideas.items} />
      </section>
      <FoldedPart {...text.use} />
      <FoldedPart {...text.more} />
    </>
  );
}

type Texts = readonly { title: string; text: string }[];

/** A part that opens on a tap, so the screen stays short on a phone. */
function FoldedPart({ title, items }: { title: string; items: Texts }) {
  return (
    <details className="group rounded-xl border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <h2 className="text-lg font-bold">{title}</h2>
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground group-open:rotate-180"
        />
      </summary>
      <div className="px-4 pb-1">
        <Texts items={items} />
      </div>
    </details>
  );
}

/**
 * Short texts, each under its own heading, with a light line between them.
 * No boxes around them: in the practice app, a box is something to tap.
 */
function Texts({ items }: { items: Texts }) {
  return (
    <ul className="divide-y leading-relaxed">
      {items.map((item) => (
        <li key={item.title} className="flex flex-col gap-1 py-4">
          <h3 className="font-bold">{item.title}</h3>
          <p>{item.text}</p>
        </li>
      ))}
    </ul>
  );
}
