import type { Block, Inline, Line } from "@/domain/content";

import { MathText } from "./math-text";

// A lesson as the content build compiles it (ADR 007): blocks of lines, and
// lines of text, bold text and math. Every expression goes through MathText,
// so a lesson can't show a number any other way.

/** One line: a paragraph's text, a list item, a question or an answer. */
export function LessonLine({ line }: { line: Line }) {
  return line.map((inline, index) => <Piece key={index} inline={inline} />);
}

function Piece({ inline }: { inline: Inline }) {
  switch (inline.type) {
    case "text":
      return inline.text;
    case "math":
      return <MathText tokens={inline.tokens} />;
    case "strong":
      return (
        <strong>
          {inline.children.map((child, index) => (
            <Piece key={index} inline={child} />
          ))}
        </strong>
      );
  }
}

/** A lesson's explanation. Its headings are `<h2>`, under the skill's title. */
export function LessonBlocks({ blocks }: { blocks: readonly Block[] }) {
  return blocks.map((block, index) => (
    <LessonBlock key={index} block={block} />
  ));
}

function LessonBlock({ block }: { block: Block }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p>
          <LessonLine line={block.children} />
        </p>
      );
    case "heading":
      return (
        <h2 className="text-lg font-bold">
          <LessonLine line={block.children} />
        </h2>
      );
    case "list": {
      const items = block.items.map((item, index) => (
        <li key={index}>
          <LessonLine line={item} />
        </li>
      ));
      // Numbered lists count in Arabic-Indic digits, like every number.
      return block.ordered ? (
        <ol className="flex list-[arabic-indic] flex-col gap-1 ps-6">
          {items}
        </ol>
      ) : (
        <ul className="flex list-disc flex-col gap-1 ps-6">{items}</ul>
      );
    }
    case "image":
      return (
        // A small SVG carried in the lesson itself, so it shows offline;
        // Next.js's Image has nothing to optimize in it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={block.src} alt={block.alt} className="h-auto max-w-full" />
      );
  }
}
