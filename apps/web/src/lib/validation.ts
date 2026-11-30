import type { Credentials } from "./auth";

export const PASSWORD_MIN_LENGTH = 8;

// Simple on purpose: something@something.something with no spaces.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface FieldErrors {
  email?: string;
  password?: string;
}

/** Returns an error message per invalid field. An empty object means the form is valid. */
export function validateCredentials({ email, password }: Credentials): FieldErrors {
  const errors: FieldErrors = {};

  if (!email.trim()) {
    errors.email = "יש להזין כתובת אימייל";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = "כתובת האימייל אינה תקינה";
  }

  if (!password) {
    errors.password = "יש להזין סיסמה";
  } else if (password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `הסיסמה חייבת להכיל לפחות ${PASSWORD_MIN_LENGTH} תווים`;
  }

  return errors;
}
