/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import { EndToEndSpecs } from "./parts/end-to-end-specs.ts";
import { SpecPart } from "./parts/spec-part.ts";
import { ProcessRunner } from "./processes/process-runner.ts";

export class EndToEndTest {
  private static readonly SHARD: string = "--shard=";
  private static readonly SHARD_VALUE: string = `--shard takes a part and the parts, such as 2/4, with 2 to ${SpecPart.MOST_PARTS} parts.\n`;
  private static readonly USAGE_EXIT_CODE: number = 2;
  private static readonly FOLDER: string = "src/noldova.teamrun/tests/e2e";
  private static readonly TYPE_CHECK: readonly string[] = ["node_modules/typescript/bin/tsc", "-p", EndToEndTest.FOLDER];
  private static readonly TEST: readonly string[] = ["node_modules/playwright/cli.js", "test", "--config", `${EndToEndTest.FOLDER}/playwright.config.ts`];
  private static readonly SPECS_VARIABLE: string = "TEAMRUN_E2E_SPECS";
  private static readonly SPECS_SEPARATOR: string = ",";
  private static readonly EVENT_VARIABLE: string = "GITHUB_EVENT_NAME";
  private static readonly PULL_REQUEST: string = "pull_request";

  private readonly root: string;
  private readonly runner: ProcessRunner;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly output: Writable;

  public constructor(root: string, runner: ProcessRunner, environment: NodeJS.ProcessEnv, output: Writable) {
    this.root = root;
    this.runner = runner;
    this.environment = environment;
    this.output = output;
  }

  public async runAsync(args: readonly string[]): Promise<number> {
    const shards = args.filter(t => t.startsWith(EndToEndTest.SHARD));
    const rest = args.filter(t => !t.startsWith(EndToEndTest.SHARD));
    const parts = shards.map(t => SpecPart.parse(t.slice(EndToEndTest.SHARD.length)));
    if (parts.length > 1 || parts.some(t => Object.isNull(t))) {
      this.output.write(EndToEndTest.SHARD_VALUE);
      return EndToEndTest.USAGE_EXIT_CODE;
    }
    const checked = await this.runner.runAsync(process.execPath, EndToEndTest.TYPE_CHECK, this.root, this.environment);
    if (checked !== 0)
      return checked ?? 1;
    const [part] = parts;
    const environment = Object.isNullOrUndefined(part) ? this.environment : await this.environmentOfAsync(part);
    return await this.runner.runAsync(process.execPath, [...EndToEndTest.TEST, ...rest], this.root, environment) ?? 1;
  }

  private async environmentOfAsync(part: SpecPart): Promise<NodeJS.ProcessEnv> {
    const isPullRequest = this.environment[EndToEndTest.EVENT_VARIABLE] === EndToEndTest.PULL_REQUEST;
    const specs = await new EndToEndSpecs(path.join(this.root, EndToEndTest.FOLDER), process.platform, isPullRequest).selectAsync(part);
    this.output.write(`Running part ${part.label} of the end-to-end test: ${specs.files.length} spec files, about ${Math.round(specs.seconds)} s by ${EndToEndSpecs.TIMES_FILE}.\n`);
    if (specs.untimed.length > 0)
      this.output.write(`${EndToEndSpecs.TIMES_FILE} has no time for ${specs.untimed.join(", ")}, so each counts as an average spec file.\n`);
    return { ...this.environment, [EndToEndTest.SPECS_VARIABLE]: specs.files.join(EndToEndTest.SPECS_SEPARATOR) };
  }
}

if (import.meta.main)
  process.exitCode = await new EndToEndTest(process.cwd(), new ProcessRunner(), process.env, process.stdout).runAsync(process.argv.slice(2));
