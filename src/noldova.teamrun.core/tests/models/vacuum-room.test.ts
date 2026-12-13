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
  public needsTheBytesInUseWithTheMarginForTheCopyTheLogAndTheSearchIndexMadeAgain(): void {
    const room = new VacuumRoom(1000);

    Assert.areEqual(Math.ceil(1000 * Resources.vacuumSpaceMargin), room.needed);
    Assert.areEqual(1000, room.liveBytes);
  }

  @TestMethod
  public findsTheLesserOfAThirdOfTheDataDisksFreeSpaceAndTheTemporaryDisks(): void {
    const room = new VacuumRoom(1000);

    Assert.areEqual("500,300,0", [room.available(1500, 800), room.available(1500, 300), room.available(0, 800)].join(","));
  }

  @TestMethod
  public refusesAVacuumOnlyWhenTheRoomAvailableIsShortOfWhatItNeeds(): void {
    const room = new VacuumRoom(1_000_000_000);

    const short = room.refusalOf(3_000_000_000, 5_000_000_000);
    const enough = room.refusalOf(4_000_000_000, 2_000_000_000);

    Assert.areEqual(Resources.formatVacuumSkipped(1_100_000_000, 1_000_000_000), short);
    Assert.areEqual("The disk had room for 1000 MB of the 1100 MB each of VACUUM's copy of the database, its write-ahead log and the search index made again may take; "
      + "the reclaim gives the free pages back in steps instead.", short);
    Assert.isNull(enough);
  }

  @TestMethod
  public isWithinTheLimitUpToItsBytesInUseAndNotAbove(): void {
    const verdicts = [0, Resources.vacuumLiveBytesLimit, Resources.vacuumLiveBytesLimit + 1].map(t => new VacuumRoom(t).isWithinLimit);

    Assert.areEqual("true,true,false", verdicts.join(","));
  }
}
