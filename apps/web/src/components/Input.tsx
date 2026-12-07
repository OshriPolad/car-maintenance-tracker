import { useId, type InputHTMLAttributes } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  /** Validation message shown under the field. */
  error?: string;
  /** Short help text under the field, hidden while there is an error. */
  hint?: string;
}

export default function Input({ label, error, hint, className = "", ...props }: InputProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        // text-base (16px) stops iOS from zooming in when the field is focused.
        className={`block min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-base focus:ring-2 focus:ring-slate-400 focus:outline-none ${error ? "border-red-500" : "border-slate-300"} ${className}`}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-sm text-red-600">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-sm text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
