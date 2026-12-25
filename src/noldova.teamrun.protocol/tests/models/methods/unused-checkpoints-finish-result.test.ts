/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FilesNotPutBack, UnusedCheckpointsFinishOutcome, UnusedCheckpointsFinishResult } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedCheckpointsFinishResultTests {
  private static readonly json: object = { outcome: "Blocked", paths: ["menu.html"], notPutBack: [{ folder: "Files not put back", paths: ["images/map.png"] }] };

  @TestMethod
  public roundTripsThroughJson(): void {
    for (const outcome of Object.values(UnusedCheckpointsFinishOutcome))
      Assert.areEqual(JSON.stringify({ outcome, paths: [], notPutBack: [] }),
        JSON.stringify(UnusedCheckpointsFinishResult.fromJson(new UnusedCheckpointsFinishResult(outcome).toJson()).toJson()));
    const result = new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Blocked, ["menu.html"],
      [new FilesNotPutBack("Files not put back", ["images/map.png"])]);
    Assert.areEqual(JSON.stringify(UnusedCheckpointsFinishResultTests.json), JSON.stringify(result.toJson()));
    Assert.areEqual(JSON.stringify(UnusedCheckpointsFinishResultTests.json),
      JSON.stringify(UnusedCheckpointsFinishResult.fromJson(UnusedCheckpointsFinishResultTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    for (const field of ["outcome", "paths", "notPutBack"])
      Assert.areEqual(`$.${field}`,
        Assert.throws(() => UnusedCheckpointsFinishResult.fromJson({ ...UnusedCheckpointsFinishResultTests.json, [field]: 1 }), JsonException).path);
  }
}
