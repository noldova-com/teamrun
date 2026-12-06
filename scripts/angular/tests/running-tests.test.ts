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
import type { IVitestPluginContext } from "../interfaces/i-vitest-plugin-context.ts";
import { NodeDelays } from "../node-delays.ts";
import { RunningTests } from "../running-tests.ts";

const name = "app/history-message.component.spec.ts > HistoryMessageComponent > shows a tool call's output";
const reported = `The test "${name}" has run for 60 s and not ended`;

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
    for (const delay of [...this.pending].filter(pending => pending.until <= this.now)) {
      this.pending.delete(delay);
      delay.resolve();
    }
    await setImmediate();
    await setImmediate();
  }
}

class FakeTestPage implements ITestPage {
  public readonly asked: string[] = [];
  private readonly answer: () => Promise<unknown>;

  public constructor(answer: () => Promise<unknown>) {
    this.answer = answer;
  }

  public evaluate(expression: string): Promise<unknown> {
    this.asked.push(expression);
    return this.answer();
  }
}

class FakeTestCommandContext implements ITestCommandContext {
  public readonly logged: string[] = [];
  public readonly project: IVitestPluginContext = { vitest: { logger: { log: message => void this.logged.push(message) }, onClose: () => undefined } };
  public readonly page: FakeTestPage;

  public constructor(page: FakeTestPage) {
    this.page = page;
  }
}

const answering = (): FakeTestPage => new FakeTestPage(() => Promise.resolve(true));
const silent = (): FakeTestPage => new FakeTestPage(() => new Promise(() => undefined));
const lost = (): FakeTestPage => new FakeTestPage(() => Promise.reject(new Error("Target page, context or browser has been closed")));

describe("RunningTests", () => {
  it("logs nothing for a test that ends before 60 s", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(answering());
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
    const context = new FakeTestCommandContext(answering());

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [`${reported}: its page answered, so the test waits on something that hasn't come.`]);
    assert.deepEqual(context.page.asked, ["true"]);
  });

  it("says the page's main thread is busy or frozen when the page doesn't answer within 10 s", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(silent());

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);
    await delays.advanceAsync(RunningTests.ANSWER_WAIT - 1);

    assert.deepEqual(context.logged, []);

    await delays.advanceAsync(1);

    assert.deepEqual(context.logged, [`${reported}: its page didn't answer within 10 s, so the page's main thread is busy or frozen.`]);
  });

  it("says the run has lost the page when asking the page fails", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(lost());

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [`${reported}: asking its page failed, so the run has lost the page: Target page, context or browser has been closed.`]);
  });

  it("gives a failure that isn't an Error as text", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(new FakeTestPage(() => Promise.reject("closed")));

    new RunningTests(delays).started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [`${reported}: asking its page failed, so the run has lost the page: closed.`]);
  });

  it("counts a test started again, as on a retry, from its new start", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(answering());
    const tests = new RunningTests(delays);

    tests.started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER - 1);
    tests.started(context, name);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER - 1);

    assert.deepEqual(context.logged, []);

    await delays.advanceAsync(1);

    assert.equal(context.logged.length, 1);
  });

  it("follows tests of different files apart", async () => {
    const delays = new ManualDelays();
    const context = new FakeTestCommandContext(answering());
    const tests = new RunningTests(delays);
    const other = "app/composer.component.spec.ts > ComposerComponent > sends";

    tests.started(context, name);
    tests.started(context, other);
    tests.ended(context, other);
    await delays.advanceAsync(RunningTests.REPORTED_AFTER);

    assert.deepEqual(context.logged, [`${reported}: its page answered, so the test waits on something that hasn't come.`]);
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
