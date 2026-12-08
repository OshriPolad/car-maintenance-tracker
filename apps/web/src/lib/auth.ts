import type {
  AuthTokens,
  LoginRequest,
  LogoutRequest,
  MeResponse,
  RegisterRequest,
} from "@cmt/shared";
import { apiGet, apiPost } from "./api";
import type { StatusMessages } from "./errors";

/** Wording for the error statuses of POST /auth/login (429 and the rest use the defaults). */
export const LOGIN_ERROR_MESSAGES: StatusMessages = {
  400: "האימייל או הסיסמה אינם תקינים",
  // The API never says whether the email or the password was wrong, on purpose. Do the same.
  401: "אימייל או סיסמה שגויים",
};

/** Wording for the error statuses of POST /auth/register. */
export const REGISTER_ERROR_MESSAGES: StatusMessages = {
  400: "האימייל או הסיסמה אינם תקינים",
  409: "כתובת האימייל כבר רשומה",
};

// Endpoints of apps/api/src/auth and apps/api/src/users. Login, register and logout need no access
// token ({ auth: false }), so a 401 from them is never answered with a token refresh.
export const authApi = {
  login: (credentials: LoginRequest) =>
    apiPost<AuthTokens>("/auth/login", credentials, { auth: false }),

  register: (credentials: RegisterRequest) =>
    apiPost<AuthTokens>("/auth/register", credentials, { auth: false }),

  /** Revokes the whole session of this refresh token. The API always answers 204. */
  logout: (refreshToken: string) =>
    apiPost<void>("/auth/logout", { refreshToken } satisfies LogoutRequest, { auth: false }),

  /** The logged-in user. Needs the access token. */
  me: () => apiGet<MeResponse>("/users/me"),
};
