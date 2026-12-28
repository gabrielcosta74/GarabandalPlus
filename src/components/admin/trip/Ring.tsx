import { Face } from "./Face";
import type { Entry } from "./model";
import s from "./trip.module.css";

/** The person's photo or initials inside the payment plan: one arc for each payment. */
export function Ring({ entry, large }: { entry: Entry; large?: boolean }) {
  const steps = entry.steps.length
    ? entry.steps
    : [
        {
          key: "all",
          amount: entry.total || 1,
          paid: entry.paid,
          state: entry.owed ? "ahead" : "paid",
        },
      ];
  const gap = steps.length > 1 ? (large ? 3.4 : 5) : 0;
  const size = 100 / steps.length;
  return (
    <span className={s.ring} data-large={large || undefined} aria-hidden>
      <svg viewBox="0 0 48 48">
        {steps.map((step, i) => {
          const length = Math.max(size - gap, 1);
          const share = Math.min(1, step.amount ? step.paid / step.amount : 0);
          const arc = {
            pathLength: 100,
            strokeDashoffset: -(i * size + gap / 2),
          };
          return (
            <g key={step.key}>
              <circle
                {...arc}
                cx="24"
                cy="24"
                r="21.5"
                data-late={step.state === "late" || undefined}
                strokeDasharray={`${length} 200`}
              />
              {share > 0.01 && (
                <circle
                  {...arc}
                  cx="24"
                  cy="24"
                  r="21.5"
                  data-paid={entry.owed ? "part" : "all"}
                  strokeDasharray={`${length * share} 200`}
                />
              )}
            </g>
          );
        })}
      </svg>
      <Face people={entry.people} initials={entry.initials} large={large} />
    </span>
  );
}
