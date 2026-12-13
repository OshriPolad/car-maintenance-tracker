import { useId, type TextareaHTMLAttributes } from "react";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
}

export default function Textarea({ label, hint, className = "", ...props }: TextareaProps) {
  const id = useId();
  const hintId = `${id}-hint`;

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <textarea
        id={id}
        aria-describedby={hint ? hintId : undefined}
        rows={3}
        // text-base (16px) stops iOS from zooming in when the field is focused.
        className={`block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base focus:ring-2 focus:ring-slate-400 focus:outline-none ${className}`}
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-sm text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}
