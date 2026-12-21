import { Fragment, type ReactNode } from "react";

import type { Block, Inline, Line, MathToken } from "@/domain/content";
import type { ItemText } from "@/domain/item";

import { MathText } from "./math-text";
import { NumberLineDrawing } from "./number-line";

// A lesson as the content build compiles it (ADR 007): blocks of lines, and
// lines of text, bold text and math. Every expression goes through MathText,
// so a lesson can't show a number any other way.

/** One line: a paragraph's text, a list item, a question or an answer. */
export function LessonLine({ line }: { line: Line }) {
  return byWeight(withAttachedText(line)).map(({ bold, pieces }, index) => {
    const drawn = pieces.map((piece, i) => <Piece key={i} piece={piece} />);
    return bold ? (
      <strong key={index}>{drawn}</strong>
    ) : (
      <Fragment key={index}>{drawn}</Fragment>
    );
  });
}

/** Text, and whether it's bold. */
type Weighted = { text: string; bold: boolean };

/**
 * A piece of a line as it's drawn, bold or not: text, or an expression with
 * the text written against it, each in its own weight.
 */
type LinePiece =
  | ({ type: "text" } & Weighted)
  | {
      type: "math";
      tokens: readonly MathToken[];
      bold: boolean;
      before: Weighted;
      after: Weighted;
    };

/**
 * A line's pieces, its bold text taken apart, with the text written against
 * each expression (no space between, as in «و`-4 < 3`», «`2 + 3`.» or
 * «**`2 + 3`**.») taken from its neighbours, bold or not, and given to the
 * expression, so MathText keeps them on one line (ADR 011).
 */
function withAttachedText(line: readonly Inline[]): LinePiece[] {
  const pieces = piecesOf(line, false);
  for (const [index, piece] of pieces.entries()) {
    if (piece.type !== "math") continue;
    const previous = pieces[index - 1];
    if (previous?.type === "text") {
      const run = /\S*$/u.exec(previous.text)![0];
      previous.text = previous.text.slice(0, previous.text.length - run.length);
      piece.before = { text: run, bold: previous.bold };
    }
    const next = pieces[index + 1];
    if (next?.type === "text") {
      const run = /^\S*/u.exec(next.text)![0];
      next.text = next.text.slice(run.length);
      piece.after = { text: run, bold: next.bold };
    }
  }
  return pieces;
}

/**
 * A line's pieces, each one a copy, so giving text to an expression doesn't
 * change the line it came from; bold text is taken apart into its pieces.
 */
function piecesOf(line: readonly Inline[], bold: boolean): LinePiece[] {
  return line.flatMap((inline): LinePiece[] => {
    switch (inline.type) {
      case "text":
        return [{ type: "text", text: inline.text, bold }];
      case "math": {
        const none = { text: "", bold };
        return [
          {
            type: "math",
            tokens: inline.tokens,
            bold,
            before: none,
            after: none,
          },
        ];
      }
      case "strong":
        return piecesOf(inline.children, true);
    }
  });
}

/** A line's pieces, those next to each other in the same weight together. */
function byWeight(
  pieces: readonly LinePiece[],
): { bold: boolean; pieces: LinePiece[] }[] {
  const groups: { bold: boolean; pieces: LinePiece[] }[] = [];
  for (const piece of pieces) {
    const last = groups.at(-1);
    if (last?.bold === piece.bold) last.pieces.push(piece);
    else groups.push({ bold: piece.bold, pieces: [piece] });
  }
  return groups;
}

/**
 * Text given to an expression, in the weight it was written in: plain text
 * against a bold expression stays plain, and bold text against a plain one
 * stays bold.
 */
function inWeight(text: Weighted, around: boolean): ReactNode {
  if (!text.text || text.bold === around) return text.text;
  return text.bold ? (
    <strong>{text.text}</strong>
  ) : (
    <span className="font-normal">{text.text}</span>
  );
}

/**
 * A practice question's text (a hint, a misconception message, a step of the
 * worked solution): its line, then the number line drawn under it, if any.
 * The drawing is a block, so the text goes where a `<div>` may, not a `<p>`.
 */
export function ItemTextView({ text }: { text: ItemText }) {
  return (
    <>
      <LessonLine line={text.line} />
      {text.numberLine && <NumberLineDrawing line={text.numberLine} />}
    </>
  );
}

function Piece({ piece }: { piece: LinePiece }) {
  switch (piece.type) {
    case "text":
      return piece.text;
    case "math":
      return (
        <MathText
          tokens={piece.tokens}
          before={inWeight(piece.before, piece.bold)}
          after={inWeight(piece.after, piece.bold)}
        />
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
