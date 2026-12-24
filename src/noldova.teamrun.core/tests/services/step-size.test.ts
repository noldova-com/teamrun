/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, StepSize } from "@noldova/teamrun.core";

@TestClass
export class StepSizeTests {
  private static readonly SMALLEST: number = 16;
  private static readonly LARGEST: number = 1_024;
  private static readonly STEPS: number = 40;

  private static run(size: StepSize, timeOf: (value: number) => number): readonly number[] {
    return Array.from({ length: StepSizeTests.STEPS }, () => {
      const { value } = size;
      size.update(timeOf(value));
      return value;
    });
  }

  @TestMethod
  public startsSmallAndDoublesUpToTheLargestWhileStepsAreFast(): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), () => 1);

    Assert.areEqual("16,32,64,128,256,512,1024,1024", sizes.slice(0, 8).join());
  }

  @TestMethod
  public growsToTheLargestWhereEveryStepHasTheSameSlowCommit(): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), () => 60);

    Assert.areEqual("16,32,64,128,256,512,1024,1024", sizes.slice(0, 8).join());
  }

  @TestMethod
  public growsOnlyTillItsOwnWorkCostsAsMuchAsTheSlowCommit(): void {
    const timeOf = (value: number): number => 60 + value * 0.5;
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);

    const sizes = StepSizeTests.run(size, timeOf);

    Assert.isTrue(sizes.every(t => timeOf(t) <= timeOf(StepSizeTests.SMALLEST) * Resources.reclaimStepGrowth), sizes.join());
    Assert.isTrue(size.value > 100, sizes.join());
  }

  @TestMethod
  public keepsToItsAimWhereTheWorkItselfIsSlow(): void {
    const timeOf = (value: number): number => value * 0.25;
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);

    const sizes = StepSizeTests.run(size, timeOf);

    Assert.areEqual(Resources.reclaimStepMilliseconds, timeOf(size.value), sizes.join());
  }

  @TestMethod
  public measuresTheSmallestStepAgainOnADiskThatGotSlowerOrFasterMeanwhile(): void {
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);
    StepSizeTests.run(size, () => 1);

    const slower = StepSizeTests.run(size, () => 60);
    const isGrown = size.value === StepSizeTests.LARGEST;
    StepSizeTests.run(size, () => 1);
    const slowWork = StepSizeTests.run(size, value => value * 0.25);

    Assert.isTrue(slower.includes(StepSizeTests.SMALLEST), slower.join());
    Assert.isTrue(isGrown, slower.join());
    Assert.areEqual(40, size.value, slowWork.join());
  }
}
