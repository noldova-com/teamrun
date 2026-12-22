/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer, type Server } from "node:http";

import "@noldova/context.core";
import { expect } from "playwright/test";

export class BrowserPageSites {
  private static readonly FORM_PAGE: string = "<!doctype html><title>Order</title><form method=\"post\" action=\"/sent\"><label>Name<input name=\"name\"></label>"
    + "<button>Send</button></form>";
  private static readonly SENT_PAGE: string = "<!doctype html><title>Sent</title><h1>Thanks, Ada</h1>";
  private static readonly SIGN_IN_PAGE: string = "<!doctype html><title>Sign in</title><form id=\"find\"><label>Query<input name=\"q\"></label></form>"
    + "<button type=\"button\" id=\"note\">Note</button>"
    + "<form method=\"post\" action=\"/sent\"><label>Password<input type=\"password\" name=\"pw\"></label><button>Sign in</button></form><script>"
    + "const send = t => { const r = new XMLHttpRequest(); r.open(\"POST\", \"/event\", false); r.send(t); };"
    + "document.addEventListener(\"keydown\", e => send(`keydown:${e.key}`), true);"
    + "document.addEventListener(\"input\", e => send(`input:${e.target.name}`), true);"
    + "document.getElementById(\"note\").addEventListener(\"click\", () => send(\"click:note\"));"
    + "document.getElementById(\"find\").addEventListener(\"submit\", e => { e.preventDefault(); send(\"submit:find\"); });</script>";

  public static async serveFormAsync(received: string[]): Promise<Server> {
    const server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        if (request.method === "POST")
          received.push(Buffer.concat(chunks).toString("utf8"));
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        response.end(request.method === "POST" ? BrowserPageSites.SENT_PAGE : BrowserPageSites.FORM_PAGE);
      });
    });
    await BrowserPageSites.listenAsync(server);
    return server;
  }

  public static async serveSignInAsync(events: string[], away: string): Promise<Server> {
    const server = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        if (request.method === "POST")
          events.push(request.url === "/event" ? Buffer.concat(chunks).toString("utf8") : `${request.url ?? ""} ${Buffer.concat(chunks).toString("utf8")}`);
        response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        response.end(request.url === "/sent" ? BrowserPageSites.signedInPageOf(away) : BrowserPageSites.SIGN_IN_PAGE);
      });
    });
    await BrowserPageSites.listenAsync(server);
    return server;
  }

  public static async serveAwayAsync(reached: string[]): Promise<Server> {
    const server = createServer((request, response) => {
      reached.push(`${request.method ?? ""} ${request.url ?? ""}`);
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end("<!doctype html><title>Away</title>");
    });
    await BrowserPageSites.listenAsync(server);
    return server;
  }

  public static async listenAsync(server: Server): Promise<void> {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  }

  public static portOf(server: Server): number {
    const address = server.address();
    const port = Object.isNull(address) || Object.isString(address) ? 0 : address.port;
    expect(port).toBeGreaterThan(0);
    return port;
  }

  public static originOf(server: Server): string {
    return `http://127.0.0.1:${BrowserPageSites.portOf(server)}`;
  }

  private static signedInPageOf(away: string): string {
    return "<!doctype html><title>Signed in</title><h1>Signed in</h1>"
      + "<div role=\"button\" tabindex=\"0\" id=\"continue\">Continue</div>"
      + `<form id="away" method="post" action="${away}/away"><input type="password" name="pw" value="kept"></form><script>`
      + "document.getElementById(\"continue\").addEventListener(\"click\", () => {"
      + " const r = new XMLHttpRequest(); r.open(\"POST\", \"/event\", false); r.send(\"click:continue\"); document.getElementById(\"away\").submit(); });</script>";
  }
}
