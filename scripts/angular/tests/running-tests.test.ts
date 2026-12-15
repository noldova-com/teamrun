/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { describe, it } from "node:test";

import type { IDelays } from "../interfaces/i-delays.ts";
import type { ITestCommandContext } from "../interfaces/i-test-command-context.ts";
import type { ITestPage } from "../interfaces/i-test-page.ts";
import type { IVitestLogger } from "../interfaces/i-vitest-logger.ts";
import type { IVitestPluginContext } from "../interfaces/i-vitest-plugin-context.ts";
import type { IVitestRun } from "../interfaces/i-vitest-run.ts";
import { NodeDelays } from "../node-delays.ts";
import { RunningTests } from "../running-tests.ts";

const name = "app/history-message.component.spec.ts > HistoryMessageComponent > shows a tool call's output";
const reported = `The test "${name}" has run for 60 s and not ended.`;
const running = `The test "${name}" is still running`;

class PendingDelay {
  public readonly until: number;
  public readonly resolve: () => void;

  public constructor(until: number, resolve: () => void) {
    this.until = until;
    this.resolve = resolve;
  }
}

class ManualDelays implements IDelays {
  private readonly pending: Set<PendingDelay> = new Set();
  private now: number = 0;

  public delayAsync(milliseconds: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const delay = new PendingDelay(this.now + milliseconds, resolve);
      this.pending.add(delay);
      signal.addEventListener("abort", () => {
        this.pending.delete(delay);
        reject(signal.reason);
      }, { once: true });
    });
  }

  public async advanceAsync(milliseconds: number): Promise<void> {
    this.now += milliseconds;
    for (const delay of [...this.pending].filter(t => t.until <= this.now)) {
      this.pending.delete(delay);
      delay.resolve();
    }
    await setImmediate();
    await setImmediate();
  }
}

class FakeTestPage implements ITestPage {
  private readonly answer: () => Promise<unknown>;

  public readonly asked: string[] = [];

  public constructor(answer: () => Promise<unknown>) {
    this.answer = answer;
  }

  public static answering(): FakeTestPage {
    return new FakeTestPage(() => Promise.resolve(true));
  }

  public static silent(): FakeTestPage {
    return new FakeTestPage(() => new Promise(() => undefined));
  }

  public static failing(reason: unknown): FakeTestPage {
    return new FakeTestPage(() => Promise.reject(reason));
  }

  public evaluate(expression: string): Promise<unknown> {
    this.asked.push(expression);
    return this.answer();
  }
}

class FakeVitestLogger implements IVitestLogger {
  public readonly logged: string[] = [];

  public log(message: string): void {
    this.logged.push(message);
  }
}

class FakeVitestRun implements IVitestRun {
  public readonly logger: FakeVitestLogger = new FakeVitestLogger();

  public onClose(): void {
    return undefined;
  }
}

class FakeVitestPluginContext implements IVitestPluginContext {
  public readonly vitest: FakeVitestRun = new FakeVitestRun();
}

class FakeTestCommandContext implements ITestCommandContext {
  public readonly project: FakeVitestPluginContext = new FakeVitestPluginContext();
  public readonly page: FakeTestPage;

  public constructor(page: FakeTestPage) {
    this.page = page;
  }

  public get logged(): readonly string[] {
    return this.project.vitest.logger.logged;
  }
}

describe("RunningTests", () => {
  it("logs nothing for a test that ends before 60 s", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(FakeTestPage.answering());
    const tests = new RunningTests(delays);

    tests.started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER - 1);
    tests.ended(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, []);
    assert.deepEqual(context.page.asked, []);
  });

  it("names a test still running at 60 s and says its page answered", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(FakeTestPage.answering());

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [reported, `${running}: its page answered, so the test waits on something that hasn't come.`]);
    assert.deepEqual(context.page.asked, ["true"]);
  });

  it("says the page's main thread is busy or frozen when the page doesn't answer within 10 s", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(FakeTestPage.silent());

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);
    await delays.advanceAsync(RunningTests.ANSWER_WAIT - 1);

    assert.deepEqual(context.logged, [reported]);

    await delays.advanceAsync(1);

    assert.deepEqual(context.logged, [reported, `${running}: its page didn't answer within 10 s, so the page's main thread is busy or frozen.`]);
  });

  it("says the run has lost the page when asking the page fails", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(FakeTestPage.failing(new Error("Target page, context or browser has been closed")));

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [reported, `${running}: asking its page failed, so the run has lost the page: Target page, context or browser has been closed.`]);
  });

  it("gives a failure that isn't an Error as text", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(FakeTestPage.failing("closed"));

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [reported, `${running}: asking its page failed, so the run has lost the page: closed.`]);
  });

  for (const isPageLost of [true, false])
    it(`says a test that ended while its page was asked is slow, not stuck, when the page ${isPageLost ? "was lost" : "answered"}`, async () => {
      const delays = new ManualDelays();
      const answer = Promise.withResolvers<unknown>();
      const context = new FakeTestCommandContext(new FakeTestPage(() => answer.promise));
      const tests = new RunningTests(delays);

      tests.started(context, name);
      await delays.advanceAsync(RunningTests.REPORTED_AFTER);
      tests.ended(context, name);
      if (isPageLost)
        answer.reject(new Error("Target page, context or browser has been closed"));
      else
        answer.resolve(true);
      await delays.advanceAsync(0);

      assert.deepEqual(context.logged, [reported, `The test "${name}" ended while its page was asked, so it's slow, not stuck.`]);
    });

  it("counts a test started again, as on a retry, from its new start", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(FakeTestPage.answering());
    const tests = new RunningTests(delays);

    tests.started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER - 1);
    tests.started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER - 1);

    assert.deepEqual(context.logged, []);

    await delays.advanceAsync(1);

    assert.deepEqual(context.logged, [reported, `${running}: its page answered, so the test waits on something that hasn't come.`]);
  });

  it("follows tests of different files apart", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(FakeTestPage.answering());
    const tests = new RunningTests(delays);
    const other = "app/composer.component.spec.ts > ComposerComponent > sends";

    tests.started(context, name);
    tests.started(context, other);
    tests.ended(context, other);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [reported, `${running}: its page answered, so the test waits on something that hasn't come.`]);
  });
});

describe("NodeDelays", () => {
  it("resolves once its time has passed", async () => {
    await assert.doesNotReject(new NodeDelays().delayAsync(1, new AbortController().signal));
  });

  it("rejects once its signal aborts, before its time", async () => {
    const stop = new AbortController();
    const waiting = new NodeDelays().delayAsync(RunningTests.REPORTED_AFTER, stop.signal);

    stop.abort();

    await assert.rejects(waiting, { name: "AbortError" });
  });
});
