// The seed creates a test user whose password is written in this public repository.
// It must only ever run against a local development database.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export function assertSeedAllowed(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV is production. The seed is for local development.");
  }

  const url = env.DATABASE_URL;
  if (!url) {
    throw new Error("Refusing to seed: DATABASE_URL is not set.");
  }

  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("Refusing to seed: DATABASE_URL is not a valid URL.");
  }

  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(
      "Refusing to seed: the database is not on this machine. The seed creates a test user " +
        "with a publicly known password and must never run against a shared or production database.",
    );
  }
}
