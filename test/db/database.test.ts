import { describe, expect, it } from "vitest";

import { remoteHost } from "./database.ts";

describe("remoteHost", () => {
  it.each([
    ["localhost", "postgresql://darsi@localhost:5432/darsi"],
    ["127.0.0.1", "postgresql://darsi@127.0.0.1:5432/darsi"],
    ["IPv6 loopback", "postgresql://darsi@[::1]:5432/darsi"],
    [
      "a local host parameter",
      "postgresql://darsi@localhost/darsi?host=127.0.0.1",
    ],
  ])("finds no remote host for %s", (_, url) => {
    expect(remoteHost(url)).toBeUndefined();
  });

  it("finds a remote host in the URL", () => {
    expect(remoteHost("postgresql://darsi@db.example.test/darsi")).toBe(
      "db.example.test",
    );
  });

  it("finds a remote host hidden in the host parameter, which pg uses instead", () => {
    expect(
      remoteHost("postgresql://darsi@localhost/darsi?host=db.example.test"),
    ).toBe("db.example.test");
  });

  it("finds a remote host in a list of hosts", () => {
    expect(
      remoteHost(
        "postgresql://darsi@localhost/darsi?host=localhost,db.example.test",
      ),
    ).toBe("db.example.test");
  });
});
