/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ITestCommandContext } from "./interfaces/i-test-command-context.ts";
import type { ITestPage } from "./interfaces/i-test-page.ts";

export class RunningTests {
  public static readonly REPORTED_AFTER: number = 60_000;
  public static readonly ANSWER_WAIT: number = 10_000;
  private static readonly ASKED: string = "true";
  private static readonly ANSWERED: string = "its page answered, so the test waits on something that hasn't come";
  private static readonly SILENT: string = `its page didn't answer within ${RunningTests.ANSWER_WAIT / 1000} s, so the page's main thread is busy or frozen`;

  private readonly running: Map<string, NodeJS.Timeout> = new Map();

  public readonly started: (context: ITestCommandContext, name: string) => void = (context, name) => this.start(context, name);
  public readonly ended: (context: ITestCommandContext, name: string) => void = (_context, name) => this.end(name);

  private start(context: ITestCommandContext, name: string): void {
    this.end(name);
    const timer = setTimeout(() => {
      this.running.delete(name);
      void this.reportAsync(context, name);
    }, RunningTests.REPORTED_AFTER);
    timer.unref();
    this.running.set(name, timer);
  }

  private end(name: string): void {
    const timer = this.running.get(name);
    if (Object.isUndefined(timer))
      return;
    clearTimeout(timer);
    this.running.delete(name);
  }

  private async reportAsync(context: ITestCommandContext, name: string): Promise<void> {
    const answer = await RunningTests.askAsync(context.page);
    context.project.vitest.logger.log(`The test "${name}" has run for ${RunningTests.REPORTED_AFTER / 1000} s and not ended: ${answer}.`);
  }

  private static async askAsync(page: ITestPage): Promise<string> {
    let timer: NodeJS.Timeout | undefined;
    const silent = new Promise<string>(resolve => {
      timer = setTimeout(() => resolve(RunningTests.SILENT), RunningTests.ANSWER_WAIT);
    });
    try {
      return await Promise.race([page.evaluate(RunningTests.ASKED).then(() => RunningTests.ANSWERED), silent]);
    } catch (error: unknown) {
      return `asking its page failed, so the run has lost the page: ${error instanceof Error ? error.message : String(error)}`;
    } finally {
      clearTimeout(timer);
    }
  }
}
