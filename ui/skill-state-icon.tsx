import type { SkillProgress } from "@/domain/mastery";

export type SkillState = SkillProgress["state"];

const COLOURS: Record<SkillState, string> = {
  "not-started": "text-muted-foreground",
  practising: "text-amber-700 dark:text-amber-400",
  mastered: "text-green-700 dark:text-green-400",
  passed: "text-green-700 dark:text-green-400",
  assumed: "text-muted-foreground",
};

const CHECK = "m8 12.2 2.8 2.8 5.2-5.6";

/**
 * A skill's state as an icon, told apart by its shape, not only its colour:
 * an empty circle, a half-filled one, a check in a filled circle (mastered),
 * a check in an outlined one (passed), and a dashed circle (assumed).
 * Decorative: whatever shows it says the state in words too.
 */
export function SkillStateIcon({ state }: { state: SkillState }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-state={state}
      className={`size-6 shrink-0 ${COLOURS[state]}`}
    >
      {state === "mastered" ? (
        <>
          <circle cx="12" cy="12" r="10" fill="currentColor" stroke="none" />
          <path d={CHECK} className="stroke-background" strokeWidth="2.5" />
        </>
      ) : (
        <circle
          cx="12"
          cy="12"
          r="9"
          // Eight dashes around the circle, whose length is about 56.5.
          {...(state === "assumed" && {
            strokeDasharray: "3.2 3.87",
            strokeWidth: 2.5,
          })}
        />
      )}
      {state === "practising" && (
        // The right half, where a right-to-left reader starts.
        <path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor" stroke="none" />
      )}
      {state === "passed" && <path d={CHECK} />}
    </svg>
  );
}
