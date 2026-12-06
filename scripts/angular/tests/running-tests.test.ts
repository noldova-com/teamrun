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
import type { TestContext } from "node:test";

import type { ITestCommandContext } from "../interfaces/i-test-command-context.ts";
import type { ITestPage } from "../interfaces/i-test-page.ts";
import type { IVitestPluginContext } from "../interfaces/i-vitest-plugin-context.ts";
import { RunningTests } from "../running-tests.ts";

const name = "app/history-message.component.spec.ts > HistoryMessageComponent > shows a tool call's output";
const reported = `The test "${name}" has run for 60 s and not ended`;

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

const settleAsync = async (): Promise<void> => {
  await setImmediate();
  await setImmediate();
};

const fakeTimers = (test: TestContext): void => test.mock.timers.enable({ apis: ["setTimeout"] });

describe("RunningTests", () => {
  it("logs nothing for a test that ends before 60 s", async test => {
    fakeTimers(test);
    const context = new FakeTestCommandContext(answering());
    const tests = new RunningTests();

    tests.started(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER - 1);
    tests.ended(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER);
    await settleAsync();

    assert.deepEqual(context.logged, []);
    assert.deepEqual(context.page.asked, []);
  });

  it("names a test still running at 60 s and says its page answered", async test => {
    fakeTimers(test);
    const context = new FakeTestCommandContext(answering());

    new RunningTests().started(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER);
    await settleAsync();

    assert.deepEqual(context.logged, [`${reported}: its page answered, so the test waits on something that hasn't come.`]);
    assert.deepEqual(context.page.asked, ["true"]);
  });

  it("says the page's main thread is busy or frozen when the page doesn't answer within 10 s", async test => {
    fakeTimers(test);
    const context = new FakeTestCommandContext(silent());

    new RunningTests().started(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER);
    await settleAsync();
    test.mock.timers.tick(RunningTests.ANSWER_WAIT - 1);
    await settleAsync();

    assert.deepEqual(context.logged, []);

    test.mock.timers.tick(1);
    await settleAsync();

    assert.deepEqual(context.logged, [`${reported}: its page didn't answer within 10 s, so the page's main thread is busy or frozen.`]);
  });

  it("says the run has lost the page when asking the page fails", async test => {
    fakeTimers(test);
    const context = new FakeTestCommandContext(lost());

    new RunningTests().started(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER);
    await settleAsync();

    assert.deepEqual(context.logged, [`${reported}: asking its page failed, so the run has lost the page: Target page, context or browser has been closed.`]);
  });

  it("gives a failure that isn't an Error as text", async test => {
    fakeTimers(test);
    const context = new FakeTestCommandContext(new FakeTestPage(() => Promise.reject("closed")));

    new RunningTests().started(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER);
    await settleAsync();

    assert.deepEqual(context.logged, [`${reported}: asking its page failed, so the run has lost the page: closed.`]);
  });

  it("counts a test started again, as on a retry, from its new start", async test => {
    fakeTimers(test);
    const context = new FakeTestCommandContext(answering());
    const tests = new RunningTests();

    tests.started(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER - 1);
    tests.started(context, name);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER - 1);
    await settleAsync();

    assert.deepEqual(context.logged, []);

    test.mock.timers.tick(1);
    await settleAsync();

    assert.equal(context.logged.length, 1);
  });

  it("follows tests of different files apart", async test => {
    fakeTimers(test);
    const context = new FakeTestCommandContext(answering());
    const tests = new RunningTests();
    const other = "app/composer.component.spec.ts > ComposerComponent > sends";

    tests.started(context, name);
    tests.started(context, other);
    tests.ended(context, other);
    test.mock.timers.tick(RunningTests.REPORTED_AFTER);
    await settleAsync();

    assert.deepEqual(context.logged, [`${reported}: its page answered, so the test waits on something that hasn't come.`]);
  });
});
