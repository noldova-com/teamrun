/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataException } from "@noldova/context.data";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, StepPace } from "@noldova/teamrun.core";

import { CountedWork } from "../fixtures/counted-work.fixture.js";
import { MessageChangeHost } from "../fixtures/message-change-host.fixture.js";
import { RecordedRests } from "../fixtures/recorded-rests.fixture.js";

@TestClass
export class SteppedWorkTests {
  @TestMethod
  public async takesAsManyRowsAsFitAStepAndALargerOneOnItsOwnWithARestAfterEach(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const rests = new RecordedRests();
    const work = new CountedWork(host.connection, new StepPace(rests));
    const large = Resources.indexStepBytes * 2;
    work.sizes.push(Resources.firstIndexStepBytes - 1, 1, large, large);

    Assert.isTrue(await work.runAsync(new AbortController().signal));

    Assert.areEqual("0-1,2,3", work.steps.join());
    Assert.areEqual(3, rests.events.length);
  }

  @TestMethod
  public async takesNoStepOnceItIsStopped(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const work = new CountedWork(host.connection);
    work.sizes.push(1);

    Assert.isFalse(await work.runAsync(AbortSignal.abort()));
    Assert.areEqual(0, work.steps.length);
  }

  @TestMethod
  public async endsWithAStepsFailure(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const work = new CountedWork(host.connection);
    work.failure = new DataException("The disk is full.");

    await Assert.throwsAsync(() => work.runAsync(new AbortController().signal), DataException);
  }
}
