/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { PassThrough } from "node:stream";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProgramOutput } from "@noldova/teamrun.core";

@TestClass
export class ProgramOutputTests {
  private static readonly LENGTH: number = 3_000_000;
  private static readonly SCRIPT: string = `const { spawn } = require("node:child_process");
const holder = spawn(process.execPath, ["-e", "setTimeout(() => undefined, 90000)"], { detached: true, stdio: ["ignore", "inherit", "ignore"], windowsHide: true });
holder.unref();
holder.once("spawn", () => process.stdout.write(holder.pid + " " + "x".repeat(${String(ProgramOutputTests.LENGTH)}) + " END"));`;

  @TestMethod
  public async readsAllThatAnEndedProgramWroteWhileAProgramItLeftHoldsItsOutput(): Promise<void> {
    const program = spawn(process.execPath, ["-e", ProgramOutputTests.SCRIPT], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    let output = String.empty;
    program.stdout.setEncoding("utf8").on("data", (text: string) => output += text);
    await once(program, "exit");

    await ProgramOutput.readRestAsync(program.stdout);

    const [holder, body, end] = output.split(" ");
    const isHeld = process.kill(Number(holder), 0) && !program.stdout.readableEnded;
    process.kill(Number(holder));
    program.stdout.destroy();
    Assert.areEqual(JSON.stringify([ProgramOutputTests.LENGTH, "END", true]), JSON.stringify([body?.length, end, isHeld]));
  }

  @TestMethod
  public async returnsForAnOutputThatHasEndedOrWasClosed(): Promise<void> {
    const ended = new PassThrough();
    ended.end("last");
    const closed = new PassThrough();
    closed.destroy();

    await ProgramOutput.readRestAsync(ended);
    await ProgramOutput.readRestAsync(closed);

    Assert.areEqual("true true", `${ended.readableEnded} ${closed.destroyed}`);
  }
}
