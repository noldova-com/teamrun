/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, writeFileSync } from "node:fs";
import { PassThrough } from "node:stream";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { FakePi } from "./fake-pi.fixture.js";
import { FakeProgram } from "./fake-program.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

@TestClass
export class FakePiTests {
  @TestMethod
  public refusesToRunAKeyCommandInsideTheTestsProcessWhateverItsProcessIdIs(): void {
    using directory = new TemporaryDirectory();
    writeFileSync(directory.resolve("auth.json"), JSON.stringify({ anthropic: { type: "api_key", key: "!echo ran > ran.txt" } }));
    const program = new FakeProgram(false, process.pid, ["auth", "check", "--provider", "anthropic"], { ...process.env, PI_CODING_AGENT_DIR: directory.path }, directory.path,
      new PassThrough(), new PassThrough(), new PassThrough(), () => undefined, () => undefined);

    const error = Assert.throws(() => new FakePi(program).run(), Error);

    Assert.isTrue(error.message.includes("PiTestHost.withProcesses"), error.message);
    Assert.isFalse(existsSync(directory.resolve("ran.txt")));
  }
}
