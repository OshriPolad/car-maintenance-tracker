import { ApiError, NetworkError } from "./http";
import { SessionExpiredError } from "./session";

/** Hebrew message per HTTP status, for screens that need their own wording. */
export type StatusMessages = Partial<Record<number, string>>;

const GENERIC_MESSAGE = "משהו השתבש, נסו שוב בעוד רגע";

const DEFAULT_STATUS_MESSAGES: StatusMessages = {
  401: "פג תוקף ההתחברות, יש להתחבר מחדש",
  429: "בוצעו יותר מדי ניסיונות, נסו שוב בעוד דקה",
};

/** Turns any error into a message that is safe to show to the user (never technical details). */
export function toUserMessage(error: unknown, messages: StatusMessages = {}): string {
  if (error instanceof ApiError) {
    return messages[error.status] ?? DEFAULT_STATUS_MESSAGES[error.status] ?? GENERIC_MESSAGE;
  }
  if (error instanceof NetworkError) return "אין חיבור לשרת, בדקו את החיבור ונסו שוב";
  if (error instanceof SessionExpiredError) return DEFAULT_STATUS_MESSAGES[401] ?? GENERIC_MESSAGE;
  return GENERIC_MESSAGE;
}

/** React Query retry rule: repeat network and server hiccups, never answers that will not change. */
export function isRetryable(error: unknown): boolean {
  if (error instanceof SessionExpiredError) return false;
  if (error instanceof ApiError) return error.status >= 500;
  return true;
}
