import { createServer, request, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";

// A second deployment of Darsi without a second build: a small server in
// front of the test one, which passes everything on and, once `deploy` is
// called, changes the practice page and its version in the service worker's
// list, as a new build would.

export type Site = {
  /** The address of this server: its own site, apart from the test one's. */
  origin: string;
  /**
   * From now on, serves a new version, with these texts of the practice page
   * replaced.
   */
  deploy: (replacements: Record<string, string>) => void;
  close: () => Promise<void>;
};

/** The practice page's version in sw.js, whichever property comes first. */
const PAGE_VERSION =
  /(revision:"[^"]*)(",url:"\/practice")|(url:"\/practice",revision:"[^"]*)(")/;

/**
 * The browser's own copy would hide a new version: the test server doesn't
 * know that anything changed.
 */
const CACHE_HEADERS = ["if-none-match", "if-modified-since"];

export async function serveDeployments(target: string): Promise<Site> {
  const { hostname, port: targetPort } = new URL(target);
  let deployed: Record<string, string> | undefined;

  function change(path: string, text: string): string {
    if (deployed === undefined) return text;
    if (path === "/sw.js") {
      const changed = text.replace(PAGE_VERSION, "$1$3-new$2$4");
      if (changed === text) throw new Error("sw.js has no practice page");
      return changed;
    }
    let changed = text;
    for (const [from, to] of Object.entries(deployed)) {
      if (!changed.includes(from)) throw new Error(`Not on the page: ${from}`);
      changed = changed.replaceAll(from, to);
    }
    return changed;
  }

  const server = createServer((incoming, outgoing) => {
    const headers: IncomingHttpHeaders = { ...incoming.headers };
    const path = incoming.url!;
    const [pathname] = path.split("?");
    const isChanged = pathname === "/sw.js" || pathname === "/practice";
    if (isChanged) {
      for (const name of CACHE_HEADERS) delete headers[name];
      headers["accept-encoding"] = "identity";
    }
    // Always the test server: a path such as //example.com would otherwise name
    // another one.
    const passedOn = request(
      { hostname, port: targetPort, path, method: incoming.method, headers },
      (answer) => {
        if (!isChanged) {
          outgoing.writeHead(answer.statusCode!, answer.headers);
          answer.pipe(outgoing);
          return;
        }
        const chunks: Buffer[] = [];
        answer.on("data", (chunk: Buffer) => chunks.push(chunk));
        answer.on("end", () => {
          const answerHeaders = { ...answer.headers };
          for (const name of [
            "content-length",
            "transfer-encoding",
            "etag",
            "last-modified",
          ]) {
            delete answerHeaders[name];
          }
          outgoing.writeHead(answer.statusCode!, answerHeaders);
          outgoing.end(change(pathname, Buffer.concat(chunks).toString()));
        });
      },
    );
    passedOn.on("error", () => outgoing.destroy());
    incoming.pipe(passedOn);
  });
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));

  const { port } = server.address() as AddressInfo;
  return {
    origin: `http://localhost:${port}`,
    deploy(replacements) {
      deployed = replacements;
    },
    close() {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
