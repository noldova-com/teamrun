/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Failure, FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ScratchTrashOutcome } from "@noldova/teamrun.core";
import { RuntimeScratchTrash } from "@noldova/teamrun.runtime";

@TestClass
export class RuntimeScratchTrashTests {
  @TestMethod
  public async saysWhatTheSystemsTrashDidWithTheItem(): Promise<void> {
    const asked: string[] = [];
    const moving = new RuntimeScratchTrash({
      moveAsync: (folder, name) => {
        asked.push(`${folder}|${name}`);
        return Promise.resolve();
      }
    });
    const failing = (error: Error): RuntimeScratchTrash => new RuntimeScratchTrash({ moveAsync: () => Promise.reject(error) });
    const failure = (code: FailureCode): MethodFailureException => new MethodFailureException(new Failure(code, "No"));

    Assert.areEqual(ScratchTrashOutcome.Moved, await moving.moveAsync("/data/scratch/c1", "a.txt"));
    Assert.areEqual("/data/scratch/c1|a.txt", asked.join());
    Assert.areEqual(ScratchTrashOutcome.Gone, await failing(failure(FailureCode.NotFound)).moveAsync("/f", "a"));
    Assert.areEqual(ScratchTrashOutcome.Refused, await failing(failure(FailureCode.Unavailable)).moveAsync("/f", "a"));
    Assert.areEqual(ScratchTrashOutcome.Refused, await failing(failure(FailureCode.InvalidParams)).moveAsync("/f", "a"));
    await Assert.throwsAsync(() => failing(new RangeError("other")).moveAsync("/f", "a"), RangeError);
  }
}
