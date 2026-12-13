import Button from "./Button";

interface ConfirmRowProps {
  /** For example "למחוק את הרכב?". */
  question: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
  /** Shown when the action failed. */
  error?: string;
}

/** An "are you sure?" row inside the page. Used instead of the browser's confirm() popup. */
export default function ConfirmRow({
  question,
  confirmLabel,
  onConfirm,
  onCancel,
  loading = false,
  error,
}: ConfirmRowProps) {
  return (
    <div
      role="group"
      aria-label={question}
      className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3"
    >
      <p className="font-medium text-red-900">{question}</p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="danger" onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          ביטול
        </Button>
      </div>
    </div>
  );
}
