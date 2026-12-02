import { ApiError, apiPost } from "./api";

export interface Credentials {
  email: string;
  password: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface AuthApi {
  login: (credentials: Credentials) => Promise<AuthTokens>;
  register: (credentials: Credentials) => Promise<AuthTokens>;
}

/** An error whose message is already in Hebrew and safe to show to the user. */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

// ---- THE ONE-LINE SWITCH ---------------------------------------------------
// Set to false when the backend auth endpoints (Roei) are ready.
const USE_MOCK = true;
// ----------------------------------------------------------------------------

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Turns anything that went wrong into an error with a Hebrew message. */
function toAuthError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  if (error instanceof ApiError) {
    if (error.status === 401) return new AuthError("אימייל או סיסמה שגויים");
    if (error.status === 409) return new AuthError("כתובת האימייל כבר רשומה");
    return new AuthError("משהו השתבש, נסו שוב בעוד רגע");
  }
  return new AuthError("אין חיבור לשרת, בדקו את החיבור ונסו שוב");
}

/** Real backend. Paths are relative to /api (see API_BASE in api.ts). */
const realAuthApi: AuthApi = {
  // POST /api/auth/login -> { accessToken, refreshToken }
  async login(credentials) {
    try {
      return await apiPost<AuthTokens>("/auth/login", credentials);
    } catch (error) {
      throw toAuthError(error);
    }
  },
  // POST /api/auth/register: the response shape is not agreed yet. We assume it
  // returns tokens like login does. Confirm with Roei (Backend & Auth).
  async register(credentials) {
    try {
      return await apiPost<AuthTokens>("/auth/register", credentials);
    } catch (error) {
      throw toAuthError(error);
    }
  },
};

/** Fake backend for development. Answers after a short delay, like a real request. */
const mockAuthApi: AuthApi = {
  async login({ email }) {
    await wait(800);
    // Try fail@example.com to see the error state.
    if (email.toLowerCase() === "fail@example.com") {
      throw new AuthError("אימייל או סיסמה שגויים");
    }
    return { accessToken: "mock-access-token", refreshToken: "mock-refresh-token" };
  },
  async register({ email }) {
    await wait(800);
    // Try taken@example.com to see the error state.
    if (email.toLowerCase() === "taken@example.com") {
      throw new AuthError("כתובת האימייל כבר רשומה");
    }
    return { accessToken: "mock-access-token", refreshToken: "mock-refresh-token" };
  },
};

export const authApi: AuthApi = USE_MOCK ? mockAuthApi : realAuthApi;
