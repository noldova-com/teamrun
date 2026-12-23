/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";

import { ProcessCommand } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "./temporary-directory.fixture.js";
import { TestProgram } from "./test-program.fixture.js";

export class HeldOutput implements Disposable {
  public static readonly LENGTH: number = 3_000_000;
  public static readonly END: string = "END";
  private static readonly SCRIPT: string = `const { spawn } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const holder = spawn(process.execPath, ["-e", "setTimeout(() => undefined, 90000)"], { cwd: require("node:os").tmpdir(), detached: true,
  stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
holder.unref();
holder.once("spawn", () => {
  writeFileSync(join(__dirname, "holder"), holder.pid + "\\n");
  process.stdin.destroy();
  process.stdout.write("x".repeat(${String(HeldOutput.LENGTH)}) + "${HeldOutput.END}");
});
`;

  public readonly script: string;
  private readonly directory: TemporaryDirectory = new TemporaryDirectory();

  public constructor() {
    this.script = this.directory.resolve("held-output.cjs");
    writeFileSync(this.script, HeldOutput.SCRIPT);
  }

  public get command(): ProcessCommand {
    return new ProcessCommand(process.execPath, [this.script]);
  }

  public get isHeld(): boolean {
    return this.holders.some(t => TestProgram.runs(t));
  }

  private get holders(): readonly number[] {
    return TestProgram.readIds(this.directory.resolve("holder"));
  }

  public [Symbol.dispose](): void {
    this.holders.forEach(t => TestProgram.end(t));
    this.directory[Symbol.dispose]();
  }
}
