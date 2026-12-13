import type { ReactNode } from "react";

export type BadgeTone = "red" | "amber" | "green" | "slate";

const TONE_CLASSES: Record<BadgeTone, string> = {
  red: "bg-red-100 text-red-800",
  amber: "bg-amber-100 text-amber-900",
  green: "bg-green-100 text-green-800",
  slate: "bg-slate-100 text-slate-700",
};

/** A small label next to a title or a value. */
export default function Badge({
  tone = "slate",
  children,
}: {
  tone?: BadgeTone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
