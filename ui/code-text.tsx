import { cn } from "cn";

type CodeTextProps = {
  /** The code as it's shown, for example "4829 1735". */
  value: string;
  className?: string;
};

/**
 * A sign-in code or a PIN on screen. Codes aren't amounts, so they keep the
 * Western digits a family copies them in and read left to right, inside a
 * `<bdi dir="ltr">` that keeps the right-to-left text around them in order
 * (ADR 011). Every other number goes through the number component.
 */
export function CodeText({ value, className }: CodeTextProps) {
  return (
    <bdi dir="ltr" className={cn("tracking-wider tabular-nums", className)}>
      {value}
    </bdi>
  );
}
