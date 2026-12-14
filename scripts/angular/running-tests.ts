/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IDelays } from "./interfaces/i-delays.ts";
import type { ITestCommandContext } from "./interfaces/i-test-command-context.ts";
import type { ITestPage } from "./interfaces/i-test-page.ts";

export class RunningTests {
  public static readonly REPORTED_AFTER: number = 60_000;
  public static readonly ANSWER_WAIT: number = 10_000;
  private static readonly ASKED: string = "true";
  private static readonly ANSWERED: string = "its page answered, so the test waits on something that hasn't come";
  private static readonly SILENT: string = `its page didn't answer within ${RunningTests.ANSWER_WAIT / 1000} s, so the page's main thread is busy or frozen`;

  private readonly delays: IDelays;
  private readonly running: Map<string, AbortController> = new Map();

  public readonly started: (context: ITestCommandContext, name: string) => void = (context, name) => this.start(context, name);
  public readonly ended: (context: ITestCommandContext, name: string) => void = (_context, name) => this.end(name);

  public constructor(delays: IDelays) {
    this.delays = delays;
  }

  private start(context: ITestCommandContext, name: string): void {
    this.end(name);
    const watch = new AbortController();
    this.running.set(name, watch);
    void this.watchAsync(context, name, watch);
  }

  private end(name: string): void {
    this.running.get(name)?.abort();
    this.running.delete(name);
  }

  private async watchAsync(context: ITestCommandContext, name: string, watch: AbortController): Promise<void> {
    const ended = await this.delays.delayAsync(RunningTests.REPORTED_AFTER, watch.signal).then(() => false, () => true);
    if (ended)
      return;
    context.project.vitest.logger.log(`The test "${name}" has run for ${RunningTests.REPORTED_AFTER / 1000} s and not ended.`);
    const answer = await this.askAsync(context.page);
    context.project.vitest.logger.log(watch.signal.aborted
      ? `The test "${name}" ended while its page was asked, so it's slow, not stuck.`
      : `The test "${name}" is still running: ${answer}.`);
  }

  private async askAsync(page: ITestPage): Promise<string> {
    const wait = new AbortController();
    const silent = this.delays.delayAsync(RunningTests.ANSWER_WAIT, wait.signal).then(() => RunningTests.SILENT, () => RunningTests.SILENT);
    try {
      return await Promise.race([page.evaluate(RunningTests.ASKED).then(() => RunningTests.ANSWERED), silent]);
    } catch (error: unknown) {
      return `asking its page failed, so the run has lost the page: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      wait.abort();
    }
  }
}
