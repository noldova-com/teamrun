/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";

import { ProcessRunner } from "../../../processes/process-runner.ts";
import { Test } from "../../../test.ts";
import { SeparateTestRun } from "./separate-test-run.fixture.ts";

export class SeparateTestFolders {
  private static readonly PREFIX: string = "separate-test-";
  private static readonly ANGULAR: string = "angular";
  private readonly folders: string[] = [];

  public async runAsync(args: readonly string[], environment: NodeJS.ProcessEnv): Promise<SeparateTestRun> {
    const root = this.create();
    mkdirSync(path.join(root, "scripts"));
    writeFileSync(path.join(root, "scripts", "reading-stage.ts"), "process.exitCode = 2;\n");
    return await SeparateTestFolders.runInAsync(root, args, environment);
  }

  public async runAngularAsync(): Promise<SeparateTestRun> {
    const root = this.create();
    mkdirSync(path.join(root, "src", "noldova.teamrun.window", "tests", "fixtures", "failure-screenshot"), { recursive: true });
    return await SeparateTestFolders.runInAsync(root, [SeparateTestFolders.ANGULAR], {});
  }

  public remove(): void {
    for (const folder of this.folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  }

  private create(): string {
    const root = mkdtempSync(path.join(tmpdir(), SeparateTestFolders.PREFIX));
    this.folders.push(root);
    return root;
  }

  private static async runInAsync(root: string, args: readonly string[], environment: NodeJS.ProcessEnv): Promise<SeparateTestRun> {
    let text = "";
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    const exitCode = await new Test(root, new ProcessRunner(), output, environment).runAsync(args);
    return new SeparateTestRun(root, exitCode, text);
  }
}
