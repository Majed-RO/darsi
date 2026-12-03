import { formatInteger } from "@/domain/digits";

type NumberTextProps = {
  value: number;
  className?: string;
};

/**
 * The only way to show a number (ADR 011): Arabic-Indic digits, inside a
 * `<bdi dir="rtl">`. Like the school books, -5 is drawn "٥-", with the minus
 * sign on the right. The element isolates the number's direction, so the sign
 * stays on the right even where the surroundings run left to right (a number
 * line, Latin text), and the text around it isn't reordered. Every number gets
 * one, positive or not, so there's a single rule.
 */
export function NumberText({ value, className }: NumberTextProps) {
  return (
    <bdi dir="rtl" className={className}>
      {formatInteger(value)}
    </bdi>
  );
}
