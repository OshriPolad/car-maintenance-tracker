import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { clearTokens } from "../lib/session";

afterEach(() => {
  cleanup();
  // Every test starts logged out, with no leftover tokens.
  clearTokens();
  sessionStorage.clear();
});
