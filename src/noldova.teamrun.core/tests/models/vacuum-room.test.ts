/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources, VacuumRoom } from "@noldova/teamrun.core";

@TestClass
export class VacuumRoomTests {
  @TestMethod
  public needsTheBytesInUseWithTheMarginForTheCopyAndForTheLog(): void {
    const room = new VacuumRoom(1000);

    Assert.areEqual(Math.ceil(1000 * Resources.vacuumSpaceMargin), room.needed);
    Assert.areEqual(1000, room.liveBytes);
  }

  @TestMethod
  public findsTheLesserOfHalfTheDataDisksFreeSpaceAndTheTemporaryDisks(): void {
    const room = new VacuumRoom(1000);

    Assert.areEqual("500,300,0", [room.available(1000, 800), room.available(1000, 300), room.available(0, 800)].join(","));
  }

  @TestMethod
  public isWithinTheLimitUpToItsBytesInUseAndNotAbove(): void {
    const verdicts = [0, Resources.vacuumLiveBytesLimit, Resources.vacuumLiveBytesLimit + 1].map(t => new VacuumRoom(t).isWithinLimit);

    Assert.areEqual("true,true,false", verdicts.join(","));
  }
}
