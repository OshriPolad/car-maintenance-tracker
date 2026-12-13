import type { InputHTMLAttributes } from "react";

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
}

/** A checkbox whose whole row is clickable, at least 44px tall (easy to tap on a phone). */
export default function Checkbox({ label, className = "", ...props }: CheckboxProps) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-3 ${className}`}>
      <input type="checkbox" className="size-5 shrink-0 accent-slate-900" {...props} />
      <span>{label}</span>
    </label>
  );
}
