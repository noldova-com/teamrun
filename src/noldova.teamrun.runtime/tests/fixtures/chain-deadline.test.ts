/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { ChainDeadline } from "./chain-deadline.fixture.js";

@TestClass
export class ChainDeadlineTests {
  @TestMethod
  public async returnsOnceTheChainEndsBeforeItsDeadlineWithoutDescribingIt(): Promise<void> {
    let described = 0;

    await ChainDeadline.endedAsync(Promise.resolve(), 60_000, () => {
      described++;
      return Promise.resolve("");
    });

    Assert.areEqual(0, described);
  }

  @TestMethod
  public async failsAtItsDeadlineWithWhatItDescribesWhenTheChainNeverEnds(): Promise<void> {
    const failure = await Assert.throwsAsync(() => ChainDeadline.endedAsync(new Promise<void>(() => undefined), 1, () => Promise.resolve("Turns: 3")), Error);

    Assert.areEqual("The hand-off chain didn't end within 1 ms.\nTurns: 3", failure.message);
  }

  @TestMethod
  public async passesOnTheChainsOwnFailure(): Promise<void> {
    const failure = await Assert.throwsAsync(() => ChainDeadline.endedAsync(Promise.reject(new Error("Broke.")), 60_000, () => Promise.resolve("")), Error);

    Assert.areEqual("Broke.", failure.message);
  }
}
