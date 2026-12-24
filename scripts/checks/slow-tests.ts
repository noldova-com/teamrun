/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFile } from "node:fs/promises";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import type { SlowTest } from "../angular/slow-test.ts";

export class SlowTests {
  private static readonly SUMMARY_VARIABLE: string = "GITHUB_STEP_SUMMARY";
  private static readonly ACTIONS_VARIABLE: string = "GITHUB_ACTIONS";
  private static readonly SUMMARY_HEADER: string = "### Window tests close to their time limit\n\n"
    + "These tests passed, but took 7 s or more of the usual 15 s, or the same share of a limit of their own.\n\n"
    + "| Test | File | Time | Limit |\n|---|---|---|---|\n";

  private readonly environment: NodeJS.ProcessEnv;

  public constructor(environment: NodeJS.ProcessEnv) {
    this.environment = environment;
  }

  public async reportAsync(tests: readonly SlowTest[], output: Writable): Promise<void> {
    if (tests.length === 0)
      return;
    const slowest = tests.toSorted((a, b) => b.duration / b.limit - a.duration / a.limit);
    const title = `Window tests close to their time limit: ${slowest.length}`;
    output.write(`${title}\n${slowest.map(t => `  ${SlowTests.format(t.duration)} of ${SlowTests.format(t.limit)}: ${t.name} (${t.file})\n`).join("")}`);
    if (this.environment[SlowTests.ACTIONS_VARIABLE] === "true")
      output.write(`::warning::${title}. The job's summary lists them.\n`);
    const summary = this.environment[SlowTests.SUMMARY_VARIABLE];
    if (!Object.isUndefined(summary))
      await appendFile(summary, `${SlowTests.SUMMARY_HEADER}${slowest.map(t => SlowTests.formatRow(t)).join("")}\n`);
  }

  private static formatRow(test: SlowTest): string {
    return `| ${SlowTests.escape(test.name)} | ${SlowTests.escape(test.file)} | ${SlowTests.format(test.duration)} | ${SlowTests.format(test.limit)} |\n`;
  }

  private static format(milliseconds: number): string {
    return `${(milliseconds / 1_000).toFixed(1)} s`;
  }

  private static escape(text: string): string {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
      .replaceAll("|", "&#124;").replaceAll("`", "&#96;").replaceAll("\n", " ");
  }
}
