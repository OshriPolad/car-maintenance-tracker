import { useEffect, useState } from "react";

/**
 * Mount it only while a request is running: `{isPending && <SlowHint />}`. If the request takes
 * longer than `delayMs` it explains why. The free hosting plan puts the API to sleep after a while
 * without traffic, and the first request then needs up to a minute.
 */
export default function SlowHint({ delayMs = 6000 }: { delayMs?: number }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!visible) return null;
  return (
    <p role="status" className="text-sm text-slate-600">
      השרת מתעורר, זה עשוי לקחת עד דקה…
    </p>
  );
}
