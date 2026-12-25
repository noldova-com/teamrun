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
import { FilesNotPutBack, UnusedCheckpointsDeleteResult, UnusedCheckpointsOutcome } from "@noldova/teamrun.protocol";

@TestClass
export class UnusedCheckpointsDeleteResultTests {
  @TestMethod
  public roundTripsEachOutcomeThroughJson(): void {
    for (const outcome of Object.values(UnusedCheckpointsOutcome))
      Assert.areEqual(outcome, UnusedCheckpointsDeleteResult.fromJson(new UnusedCheckpointsDeleteResult(outcome).toJson()).outcome);
  }

  @TestMethod
  public namesTheFilesThatWerentPutBackAndTheFoldersLeft(): void {
    const result = new UnusedCheckpointsDeleteResult(UnusedCheckpointsOutcome.Deleted, [new FilesNotPutBack("Files not put back", ["menu.html"])],
      [".~0123456789abcdef"]);

    Assert.areEqual(
      JSON.stringify({ outcome: "Deleted", notPutBack: [{ folder: "Files not put back", paths: ["menu.html"] }], leftFolders: [".~0123456789abcdef"] }),
      JSON.stringify(UnusedCheckpointsDeleteResult.fromJson(result.toJson()).toJson()));
  }

  @TestMethod
  public rejectsAnUnknownOutcomeWithItsPath(): void {
    Assert.areEqual("$.outcome", Assert.throws(() => UnusedCheckpointsDeleteResult.fromJson({ outcome: "Lost" }), JsonException).path);
    Assert.areEqual("$.notPutBack", Assert.throws(() => UnusedCheckpointsDeleteResult.fromJson({ outcome: "Deleted" }), JsonException).path);
    Assert.areEqual("$.leftFolders", Assert.throws(() => UnusedCheckpointsDeleteResult.fromJson({ outcome: "Deleted", notPutBack: [] }), JsonException).path);
  }
}
