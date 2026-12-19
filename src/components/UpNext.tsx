import { formatClock } from "@/helper";
import type { Slot } from "@/station/schedule";

export const UpNext = ({ slots }: { slots: Slot[] }) => (
  <section className="mt-6 text-left text-sm">
    <h2 className="text-xs uppercase tracking-wider opacity-70">Up next</h2>
    <ol>
      {slots.map((slot) => (
        <li key={slot.startsAt} className="mt-1 flex gap-3">
          <time className="w-16 shrink-0 tabular-nums opacity-70">
            {formatClock(slot.startsAt)}
          </time>
          <span className="truncate">{slot.show.title}</span>
        </li>
      ))}
    </ol>
  </section>
);
