import { assertSeedAllowed } from "./seed-guard";

const LOCAL_URL = "postgresql://cmt:cmt_dev_password@localhost:5432/cmt?schema=public";

describe("assertSeedAllowed", () => {
  it("allows a local development database", () => {
    expect(() => assertSeedAllowed({ DATABASE_URL: LOCAL_URL })).not.toThrow();
    expect(() =>
      assertSeedAllowed({ DATABASE_URL: "postgresql://u:p@127.0.0.1:5432/cmt" }),
    ).not.toThrow();
  });

  it("refuses when NODE_ENV is production, even on a local address", () => {
    expect(() => assertSeedAllowed({ NODE_ENV: "production", DATABASE_URL: LOCAL_URL })).toThrow(
      /production/,
    );
  });

  it("refuses a remote database", () => {
    expect(() =>
      assertSeedAllowed({
        DATABASE_URL: "postgresql://u:p@ep-example.eu-central-1.aws.neon.tech/db",
      }),
    ).toThrow(/not on this machine/);
  });

  it("refuses a missing or malformed DATABASE_URL", () => {
    expect(() => assertSeedAllowed({})).toThrow(/not set/);
    expect(() => assertSeedAllowed({ DATABASE_URL: "not a url" })).toThrow(/not a valid URL/);
  });
});
