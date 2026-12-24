/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, StepSize } from "@noldova/teamrun.core";

import { Listed } from "../fixtures/listed.fixture.js";

@TestClass
export class StepSizeTests {
  private static readonly SMALLEST: number = 16;
  private static readonly LARGEST: number = 1_024;
  private static readonly STEPS: number = 60;
  private static readonly SLOW_PAGE: number = 3.4;
  private static readonly VARYING: readonly number[] = [1, 0.7, 1.3, 0.85, 1.15];

  private static run(size: StepSize, timeOf: (value: number) => number): readonly number[] {
    return Array.from({ length: StepSizeTests.STEPS }, () => {
      const { value } = size;
      size.update(timeOf(value));
      return value;
    });
  }

  private static assertStaysSmall(timeOf: (value: number) => number): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), timeOf);
    const settled = sizes.slice(4);
    const larger = settled.filter(t => t > StepSizeTests.SMALLEST);

    Assert.isTrue(larger.length > 0 && larger.length < settled.length / 5, sizes.join());
    Assert.isTrue(larger.every(t => t <= StepSizeTests.SMALLEST + 2), sizes.join());
  }

  @TestMethod
  public startsSmallAndDoublesUpToTheLargestWhileStepsAreFast(): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), () => 1);

    Assert.areEqual("16,32,64,128,256,512,1024,1024", sizes.slice(0, 8).join());
  }

  @TestMethod
  @TestData(40)
  @TestData(60)
  @TestData(200)
  public growsToTheLargestWhereEveryStepHasTheSameSlowCommit(commit: number): void {
    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), () => commit);

    Assert.isTrue(sizes.slice(0, 10).includes(StepSizeTests.LARGEST), sizes.join());
    Assert.isTrue(sizes.slice(10).filter(t => t === StepSizeTests.LARGEST).length >= 45, sizes.join());
  }

  @TestMethod
  @TestData(30, 60)
  @TestData(60, 70)
  @TestData(200, 210)
  public growsOnlyTillAStepsOwnWorkFillsTheLimitOrAddsALittleToALongerCommit(commit: number, limit: number): void {
    const timeOf = (value: number): number => commit + value * 0.05;

    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), timeOf);

    Assert.isTrue(sizes.every(t => timeOf(t) <= limit + 5), sizes.join());
    Assert.isTrue(sizes.some(t => timeOf(t) >= limit - 1), sizes.join());
  }

  @TestMethod
  public keepsToItsAimWhereTheWorkItselfIsSlow(): void {
    const timeOf = (value: number): number => value * 0.25;
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);

    const sizes = StepSizeTests.run(size, timeOf);

    Assert.isTrue(sizes.every(t => timeOf(t) <= Resources.reclaimStepMilliseconds * 2), sizes.join());
    Assert.isTrue(sizes.filter(t => timeOf(t) === Resources.reclaimStepMilliseconds).length >= 50, sizes.join());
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
  public growsToTheLargestThoughTheTimeOfASlowCommitVariesFromStepToStep(): void {
    let steps = 0;
    const timeOf = (): number => 40 * Listed.at(StepSizeTests.VARYING, steps++ % StepSizeTests.VARYING.length);

    const sizes = StepSizeTests.run(new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST), timeOf);

    Assert.isTrue(sizes.slice(10).every(t => t === StepSizeTests.LARGEST), sizes.join());
  }

  @TestMethod
  public shrinksAtOnceWhenTheWorkOfLargeStepsTurnsSlow(): void {
    const size = new StepSize(StepSizeTests.SMALLEST, StepSizeTests.LARGEST);
    StepSizeTests.run(size, () => 1);

    const sizes = StepSizeTests.run(size, value => value * 0.25);

    Assert.areEqual("1024,512,40,40", sizes.slice(0, 4).join());
  }
}
