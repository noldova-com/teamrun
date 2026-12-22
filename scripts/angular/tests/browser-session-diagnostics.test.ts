/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";

import { BrowserSessionDiagnostics } from "../browser-session-diagnostics.ts";
import type { IBrowserSession } from "../interfaces/i-browser-session.ts";
import type { IBrowserSessions } from "../interfaces/i-browser-sessions.ts";
import type { IPageMessage } from "../interfaces/i-page-message.ts";
import type { IPageProvider } from "../interfaces/i-page-provider.ts";
import type { IPageRequest } from "../interfaces/i-page-request.ts";
import type { IRequestFailure } from "../interfaces/i-request-failure.ts";
import type { ISessionBrowser } from "../interfaces/i-session-browser.ts";
import type { ISessionProject } from "../interfaces/i-session-project.ts";
import type { ISessionRun } from "../interfaces/i-session-run.ts";
import type { ISessionRunContext } from "../interfaces/i-session-run-context.ts";
import type { IVitestLogger } from "../interfaces/i-vitest-logger.ts";
import type { IWatchedPage } from "../interfaces/i-watched-page.ts";

class FakeSession implements IBrowserSession {
  public readonly connected: () => void;
  public readonly ready: () => void;

  public constructor(id: string, calls: string[]) {
    this.connected = () => void calls.push(`${id} connected`);
    this.ready = () => void calls.push(`${id} ready`);
  }
}

class FakeRun implements ISessionRunContext, ISessionRun, IBrowserSessions, IVitestLogger {
  private readonly created: Map<string, IBrowserSession> = new Map();
  private readonly answers: Map<string, (error?: Error) => void> = new Map();

  public readonly vitest: ISessionRun = this;
  public readonly logger: IVitestLogger = this;
  public readonly sessions: IBrowserSessions = this;
  public readonly logged: string[] = [];
  public readonly calls: string[] = [];
  public _browserSessions?: IBrowserSessions = this;
  public opening?: Promise<void>;

  public static timeless(report: string | undefined): string[] {
    return (report ?? "").replaceAll(/\d+ ms/gu, "N ms").split("\n");
  }

  public static timeout(sessionId: string): Error {
    return new Error(`Failed to connect to the browser session "${sessionId}" [chromium] within the timeout.`);
  }

  public log(text: string): void {
    this.logged.push(text);
  }

  public createSession(sessionId: string): Promise<void> {
    this.created.set(sessionId, new FakeSession(sessionId, this.calls));
    this.opening = new Promise<void>((resolve, reject) => this.answers.set(sessionId, error => Object.isUndefined(error) ? resolve() : reject(error)));
    return this.opening;
  }

  public getSession(sessionId: string): IBrowserSession | undefined {
    return this.created.get(sessionId);
  }

  public answer(sessionId: string, error?: Error): void {
    this.answers.get(sessionId)?.(error);
  }
}

class FakeProject implements ISessionProject, ISessionBrowser, IPageProvider {
  public readonly browser?: ISessionBrowser;
  public readonly provider: IPageProvider = this;
  public pages?: Map<string, IWatchedPage>;

  public constructor(hasBrowser: boolean = true, hasPages: boolean = true) {
    if (hasBrowser)
      this.browser = this;
    if (hasPages)
      this.pages = new Map();
  }
}

class FakePage extends EventEmitter implements IWatchedPage {
  public get listening(): number {
    return ["domcontentloaded", "load", "request", "requestfinished", "requestfailed", "console", "pageerror"]
      .reduce((sum, event) => sum + this.listenerCount(event), 0);
  }
}

class FakeRequest implements IPageRequest, IRequestFailure {
  private readonly address: string;
  public readonly errorText: string;

  public constructor(address: string, errorText: string = "") {
    this.address = address;
    this.errorText = errorText;
  }

  public url(): string {
    return this.address;
  }

  public failure(): IRequestFailure | null {
    return this.errorText.length === 0 ? null : this;
  }
}

class FakeMessage implements IPageMessage {
  private readonly kind: string;
  private readonly value: string;

  public constructor(kind: string, value: string) {
    this.kind = kind;
    this.value = value;
  }

  public type(): string {
    return this.kind;
  }

  public text(): string {
    return this.value;
  }
}

describe("BrowserSessionDiagnostics", () => {
  it("logs, for a session that connects but never becomes ready, how far its page got, what it still loads, what failed and what it printed, stops listening to the page, and passes the timeout on", async () => {
    const fake = new FakeRun();
    new BrowserSessionDiagnostics().configureVitest(fake);
    const provider = new FakeProject();
    provider.pages?.set("earlier", new FakePage());
    const opening = fake.sessions.createSession("s1", provider);
    const opened = new FakePage();
    provider.pages?.set("s1", opened);
    const finished = new FakeRequest("http://127.0.0.1:63315/finished.js");
    opened.emit("domcontentloaded");
    opened.emit("request", new FakeRequest("http://127.0.0.1:63315/stuck.js"));
    opened.emit("request", finished);
    opened.emit("requestfinished", finished);
    opened.emit("requestfailed", new FakeRequest("http://127.0.0.1:63315/failed.js", "net::ERR_CONNECTION_RESET"));
    opened.emit("requestfailed", new FakeRequest("http://127.0.0.1:63315/unexplained.js"));
    opened.emit("console", new FakeMessage("error", "boom"));
    opened.emit("pageerror", new Error("not defined"));
    fake.sessions.getSession("s1")?.connected();
    const error = FakeRun.timeout("s1");
    fake.answer("s1", error);

    await assert.rejects(opening, error);
    assert.deepEqual(FakeRun.timeless(fake.logged[0]), [
      "Browser session s1 did not become ready: page at N ms, domcontentloaded at N ms, load not reached, connected at N ms, ready not reached.",
      "  Still loading: http://127.0.0.1:63315/stuck.js",
      "  Request failed: http://127.0.0.1:63315/failed.js (net::ERR_CONNECTION_RESET)",
      "  Request failed: http://127.0.0.1:63315/unexplained.js (no reason given)",
      "  Console error: boom",
      "  Page error: not defined"
    ]);
    assert.deepEqual([fake.logged.length, fake.calls, [...provider.pages?.keys() ?? []], opened.listening], [1, ["s1 connected"], ["earlier", "s1"], 0]);
  });

  it("logs nothing for a session that connects and becomes ready, passes both on, and stops listening to its page once it is ready", async () => {
    const fake = new FakeRun();
    new BrowserSessionDiagnostics().configureVitest(fake);
    const provider = new FakeProject();
    const opening = fake.sessions.createSession("s1", provider);
    const opened = new FakePage();
    provider.pages?.set("s1", opened);
    const watching = opened.listening;
    fake.sessions.getSession("s1")?.ready();
    fake.sessions.getSession("s1")?.connected();
    const settled = opened.listening;
    fake.answer("s1");

    await opening;
    assert.deepEqual([fake.logged, fake.calls, watching, settled], [[], ["s1 ready", "s1 connected"], 7, 0]);
  });

  it("keeps the last 40 things a page printed and names the first 40 requests it still loads, with a count of the rest", async () => {
    const fake = new FakeRun();
    new BrowserSessionDiagnostics().configureVitest(fake);
    const provider = new FakeProject();
    const opening = fake.sessions.createSession("s1", provider);
    const opened = new FakePage();
    provider.pages?.set("s1", opened);
    for (let index = 0; index < 45; index++) {
      opened.emit("request", new FakeRequest(`/${index}.js`));
      opened.emit("console", new FakeMessage("log", String(index)));
    }
    fake.answer("s1", FakeRun.timeout("s1"));

    await assert.rejects(opening);
    const lines = FakeRun.timeless(fake.logged[0]);
    assert.deepEqual([lines.length, lines[1], lines[40], lines[41], lines[42], lines.at(-1)],
      [82, "  Still loading: /0.js", "  Still loading: /39.js", "  And 5 more still loading.", "  Console log: 5", "  Console log: 44"]);
  });

  it("follows every session through the one map of pages it puts in place, and leaves a page it does not expect alone", async () => {
    const fake = new FakeRun();
    new BrowserSessionDiagnostics().configureVitest(fake);
    const provider = new FakeProject();
    const first = fake.sessions.createSession("s1", provider);
    const pages = provider.pages;
    const second = fake.sessions.createSession("s2", provider);
    const opened = new FakePage();
    provider.pages?.set("unexpected", new FakePage());
    provider.pages?.set("s2", opened);
    opened.emit("load");
    fake.answer("s1", FakeRun.timeout("s1"));
    fake.answer("s2", FakeRun.timeout("s2"));

    await Promise.allSettled([first, second]);
    assert.deepEqual([provider.pages === pages, FakeRun.timeless(fake.logged.join("\n"))], [true, [
      "Browser session s1 did not connect: page not reached, domcontentloaded not reached, load not reached, connected not reached, ready not reached.",
      "Browser session s2 did not connect: page at N ms, domcontentloaded not reached, load at N ms, connected not reached, ready not reached."
    ]]);
  });

  it("leaves a late page alone after its session timed out before page creation", async () => {
    const fake = new FakeRun();
    new BrowserSessionDiagnostics().configureVitest(fake);
    const provider = new FakeProject();
    const opening = fake.sessions.createSession("late", provider);
    const error = FakeRun.timeout("late");
    fake.answer("late", error);
    await assert.rejects(opening, error);

    const opened = new FakePage();
    provider.pages?.set("late", opened);
    assert.equal(provider.pages?.get("late"), opened);
    assert.equal(opened.listening, 0);
  });

  it("logs the steps it knows when the provider keeps no pages or the session is not found, once however many projects configure it", async () => {
    const fake = new FakeRun();
    const diagnostics = new BrowserSessionDiagnostics();
    diagnostics.configureVitest(fake);
    diagnostics.configureVitest(fake);
    const lost = new FakeRun();
    lost.sessions.getSession = () => undefined;
    new BrowserSessionDiagnostics().configureVitest(lost);
    const withoutPages = fake.sessions.createSession("s1", new FakeProject(true, false));
    const withoutBrowser = lost.sessions.createSession("s2", new FakeProject(false));
    fake.answer("s1", FakeRun.timeout("s1"));
    lost.answer("s2", FakeRun.timeout("s2"));

    await Promise.allSettled([withoutPages, withoutBrowser]);
    assert.deepEqual([FakeRun.timeless(fake.logged.join("\n")), FakeRun.timeless(lost.logged.join("\n"))], [
      ["Browser session s1 did not connect: page not reached, domcontentloaded not reached, load not reached, connected not reached, ready not reached."],
      ["Browser session s2 did not connect: page not reached, domcontentloaded not reached, load not reached, connected not reached, ready not reached."]
    ]);
  });

  it("masks every token in what it logs, as in a failed WebSocket's address that carries the run's API token", async () => {
    const fake = new FakeRun();
    new BrowserSessionDiagnostics().configureVitest(fake);
    const provider = new FakeProject();
    const opening = fake.sessions.createSession("s1", provider);
    const opened = new FakePage();
    provider.pages?.set("s1", opened);
    opened.emit("request", new FakeRequest("http://127.0.0.1:24316/__vitest_test__/?sessionId=s1&token=pending1"));
    opened.emit("requestfailed", new FakeRequest("ws://127.0.0.1:24316/__vitest_browser_api__?type=tester&token=failed2&sessionId=s1", "net::ERR_CONNECTION_REFUSED"));
    opened.emit("console", new FakeMessage("error", "WebSocket connection to 'ws://127.0.0.1:24316/__vitest_browser_api__?type=tester&sessionId=s1&token=Secret_3-x' failed"));
    fake.answer("s1", FakeRun.timeout("s1"));

    await assert.rejects(opening);
    assert.deepEqual(FakeRun.timeless(fake.logged[0]).slice(1), [
      "  Still loading: http://127.0.0.1:24316/__vitest_test__/?sessionId=s1&token=***",
      "  Request failed: ws://127.0.0.1:24316/__vitest_browser_api__?type=tester&token=***&sessionId=s1 (net::ERR_CONNECTION_REFUSED)",
      "  Console error: WebSocket connection to 'ws://127.0.0.1:24316/__vitest_browser_api__?type=tester&sessionId=s1&token=***' failed"
    ]);
  });

  it("forwards readiness and preserves the original promise and error when diagnostics fail", async () => {
    for (const fault of ["logger", "report", "cleanup", "listener", "session", "rejected logger"]) {
      for (const succeeds of [true, false]) {
        const fake = new FakeRun();
        const project = new FakeProject();
        const opened = new FakePage();
        const broken = (): never => { throw new Error(fault); };
        if (fault === "logger")
          fake.log = broken;
        if (fault === "rejected logger")
          fake.log = () => Promise.reject(new Error(fault));
        if (fault === "cleanup")
          opened.off = broken;
        if (fault === "listener")
          opened.on = broken;
        new BrowserSessionDiagnostics().configureVitest(fake);
        const get = fake.sessions.getSession.bind(fake.sessions);
        if (fault === "session")
          fake.sessions.getSession = broken;
        const opening = fake.sessions.createSession("test", project);
        assert.equal(opening, fake.opening);
        project.pages?.set("test", opened);
        assert.equal(project.pages?.get("test"), opened);
        if (fault === "report") {
          const request = new FakeRequest("/pending");
          request.url = broken;
          opened.emit("request", request);
        }
        const session = get("test");
        assert.ok(session);
        session.connected();
        if (succeeds) {
          session.ready();
          fake.answer("test");
          await opening;
          assert.deepEqual(fake.calls, ["test connected", "test ready"]);
        } else {
          const error = FakeRun.timeout("test");
          fake.answer("test", error);
          await assert.rejects(opening, (caught: unknown) => caught === error);
          assert.deepEqual(fake.calls, ["test connected"]);
        }
      }
    }
  });

  it("keeps the first masked failure exactly once even after ordinary messages fill the buffer", async () => {
    for (const event of ["requestfailed", "pageerror", "console"]) {
      for (const count of [0, 40]) {
        const fake = new FakeRun();
        new BrowserSessionDiagnostics().configureVitest(fake);
        const project = new FakeProject();
        const opening = fake.sessions.createSession("test", project);
        const opened = new FakePage();
        project.pages?.set("test", opened);
        const first = "first?token=example";
        opened.emit(event, event === "requestfailed" ? new FakeRequest(first) : event === "pageerror" ? new Error(first) : new FakeMessage("error", first));
        opened.emit("pageerror", new Error("later"));
        for (let index = 0; index < count; index++)
          opened.emit("console", new FakeMessage("log", String(index)));
        fake.answer("test", FakeRun.timeout("test"));
        await assert.rejects(opening);
        const report = fake.logged.join("");
        assert.equal(report.split("first?token=***").length, 2);
        assert.equal(report.includes("example"), false);
      }
    }
  });

  it("says it is off when the run keeps no browser sessions", () => {
    const fake = new FakeRun();
    delete fake._browserSessions;

    new BrowserSessionDiagnostics().configureVitest(fake);

    assert.deepEqual(fake.logged, ["Browser session diagnostics are off: this Vitest keeps no browser sessions to follow."]);
  });
});
