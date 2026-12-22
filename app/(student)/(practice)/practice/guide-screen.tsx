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
      <Part id="guide-ideas" {...text.ideas} />
      <Part id="guide-use" {...text.use} />
      <Part id="guide-more" {...text.more} />
    </>
  );
}

/** A part of the guide: short texts, each under its own heading. */
function Part({
  id,
  title,
  items,
}: {
  id: string;
  title: string;
  items: readonly { title: string; text: string }[];
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 border-t pt-6 leading-relaxed"
    >
      <h2 id={id} className="text-xl font-bold">
        {title}
      </h2>
      {/* No boxes around the texts: in the practice app, a box is a link. */}
      <ul className="flex flex-col gap-4">
        {items.map((item) => (
          <li key={item.title}>
            <h3 className="font-bold">{item.title}</h3>
            <p>{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
