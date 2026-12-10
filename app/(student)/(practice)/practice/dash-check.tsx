import type { ReactNode } from "react";

import { ar } from "@/messages/ar";
import { NumberText } from "@/ui/number-text";

// Temporary, for choosing the subtraction dash on a real phone; removed
// before the pull request is ready. Each row draws the same two expressions,
// "-2 - 3 = -5" and "6 - 5 = 1", with one candidate for subtraction, next to
// a negative number's minus sign, which stays as it is.

const SPACE = " ";
const EQUALS = "=";
const MINUS_SIGN = "−";
const EN_DASH = "–";

const CANDIDATES: { label: string; sign: ReactNode }[] = [
  {
    label: ar.practice.dashCheck.minusSign,
    sign: <span className="font-bold">{MINUS_SIGN}</span>,
  },
  {
    label: ar.practice.dashCheck.enDash,
    sign: <span className="font-bold">{EN_DASH}</span>,
  },
  {
    label: ar.practice.dashCheck.drawn,
    sign: (
      <span
        role="img"
        aria-label={ar.practice.dashCheck.subtraction}
        className="inline-block h-[0.12em] w-[0.7em] bg-current align-middle"
      />
    ),
  },
];

function Expression({
  numbers: [a, b, c],
  sign,
}: {
  numbers: [number, number, number];
  sign: ReactNode;
}) {
  return (
    <bdi dir="rtl">
      <NumberText value={a} />
      {SPACE}
      {sign}
      {SPACE}
      <NumberText value={b} />
      {SPACE}
      {EQUALS}
      {SPACE}
      <NumberText value={c} />
    </bdi>
  );
}

export function DashCheck() {
  return (
    <section aria-labelledby="dash-check" className="flex flex-col gap-3">
      <h2 id="dash-check" className="text-lg font-medium">
        {ar.practice.dashCheck.title}
      </h2>
      <ol className="flex flex-col gap-3 text-2xl">
        {CANDIDATES.map(({ label, sign }) => (
          <li key={label} className="flex items-baseline gap-6">
            <span className="w-6 text-base text-muted-foreground">{label}</span>
            <Expression numbers={[-2, 3, -5]} sign={sign} />
            <Expression numbers={[6, 5, 1]} sign={sign} />
          </li>
        ))}
      </ol>
    </section>
  );
}
