/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { TestSteps } from "./test-steps.fixture.js";

@TestClass
export class TestStepsTests {
  @TestMethod
  public async keepsWhyAStepFailedForTheStepsAfterIt(): Promise<void> {
    const steps = new TestSteps(() => "heard nothing");

    const failed = await Assert.throwsAsync(() => steps.endAsync("the wake", Promise.reject(new Error("no room"))), Error);

    Assert.areEqual("the wake failed: Error: no room [\"the wake\"] heard nothing", TestStepsTests.withoutTimes(failed.message));
    Assert.areEqual("[\"the wake\",\"the wake failed: Error: no room\"] heard nothing", TestStepsTests.withoutTimes(steps.seen));
  }

  private static withoutTimes(text: string): string {
    return text.replaceAll(/\d+ ms /g, String.empty);
  }
}
