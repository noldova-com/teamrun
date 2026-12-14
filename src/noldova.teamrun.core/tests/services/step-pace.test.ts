/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, StepPace } from "@noldova/teamrun.core";

@TestClass
export class StepPaceTests {
  @TestMethod
  public sizesTheNextStepByTheLastOnesPaceAtMostTwiceItAndTheLargestAndAtLeastOne(): void {
    const aim = Resources.reclaimStepMilliseconds;

    Assert.areEqual(200, StepPace.next(100, 1_000, 0));
    Assert.areEqual(150, StepPace.next(100, 150, 0));
    Assert.areEqual(100, StepPace.next(100, 1_000, aim));
    Assert.areEqual(25, StepPace.next(100, 1_000, aim * 4));
    Assert.areEqual(1, StepPace.next(1, 1_000, aim * 4));
  }
}
