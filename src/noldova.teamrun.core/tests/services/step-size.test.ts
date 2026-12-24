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
  private static readonly SLOW_PAGE: number = 3.4;

  private static run(size: StepSize, timeOf: (value: number) => number): readonly number[] {
    return Array.from({ length: StepSizeTests.STEPS }, () => {
      const { value } = size;
      size.update(timeOf(value));
      return value;
    });
  }

  private static assertStaysSmall(timeOf: (value: number) => number): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), timeOf);
    const settled = sizes.slice(3);
    const larger = settled.filter(t => t > StepSizeTests.SMALLEST);

    Assert.isTrue(larger.length > 0 && larger.length <= settled.length / Resources.reclaimSmallestSteps, sizes.join());
    Assert.isTrue(larger.every(t => t * StepSizeTests.SLOW_PAGE <= Resources.reclaimStepLimit), sizes.join());
  }

  @TestMethod
  public startsSmallAndDoublesUpToTheLargestWhileStepsAreFast(): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), () => 1);

    Assert.areEqual("16,32,64,128,256,512,1024,1024", sizes.slice(0, 8).join());
  }

  @TestMethod
  public growsToTheLargestWhereEveryStepHasTheSameSlowCommit(): void {
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);

    const sizes = StepSizeTests.run(size, () => 40);

    Assert.areEqual("16,24,36,54,81", sizes.slice(0, 5).join());
    Assert.areEqual(StepSizeTests.LARGEST, size.value, sizes.join());
  }

  @TestMethod
  public staysAtTheSmallestWhereTheCommitAloneTakesLongerThanTheLimit(): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), () => Resources.reclaimStepLimit + 20);

    Assert.isTrue(sizes.every(t => t === StepSizeTests.SMALLEST), sizes.join());
  }

  @TestMethod
  public growsOnlyTillAStepWithASlowCommitTakesAsLongAsTheLimit(): void {
    const timeOf = (value: number): number => 30 + value * 0.5;
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);

    const sizes = StepSizeTests.run(size, timeOf);

    Assert.isTrue(sizes.every(t => timeOf(t) <= Resources.reclaimStepLimit), sizes.join());
    Assert.isTrue(size.value > 50, sizes.join());
  }

  @TestMethod
  public keepsToItsAimWhereTheWorkItselfIsSlow(): void {
    const timeOf = (value: number): number => value * 0.25;
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);

    const sizes = StepSizeTests.run(size, timeOf);

    Assert.areEqual(Resources.reclaimStepMilliseconds, timeOf(size.value), sizes.join());
  }

  @TestMethod
  public staysAtTheSmallestWhereEvenThatIsSlowInItsWorkAndTriesALargerOneNowAndThen(): void {
    StepSizeTests.assertStaysSmall(value => value * StepSizeTests.SLOW_PAGE);
  }

  @TestMethod
  public staysAtTheSmallestWhereTheWorkIsSlowAlsoAfterASlowerFirstStep(): void {
    let steps = 0;
    StepSizeTests.assertStaysSmall(value => ++steps === 1 ? 200 : value * StepSizeTests.SLOW_PAGE);
  }

  @TestMethod
  public growsAgainAfterOneSlowStepMadeItTakeTheCommitForItsWork(): void {
    let steps = 0;
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);

    const sizes = StepSizeTests.run(size, () => ++steps === 2 ? 300 : 40);

    Assert.areEqual(StepSizeTests.SMALLEST, sizes[2], sizes.join());
    Assert.areEqual(StepSizeTests.LARGEST, size.value, sizes.join());
  }

  @TestMethod
  public followsADiskThatGetsSlowerInItsCommitAndThenInItsWork(): void {
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);
    StepSizeTests.run(size, () => 1);

    const slowCommit = StepSizeTests.run(size, () => 40);
    const grown = size.value;
    const slowWork = StepSizeTests.run(size, value => value * 0.25);

    Assert.areEqual(StepSizeTests.LARGEST, grown, slowCommit.join());
    Assert.areEqual(40, size.value, slowWork.join());
  }
}
