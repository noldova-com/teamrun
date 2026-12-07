/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AttachedFolderState } from "@noldova/teamrun.protocol";

@TestClass
export class AttachedFolderStateTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { folder: "/work/site", folderMissing: true };
    const state = AttachedFolderState.fromJson(json);

    Assert.areEqual("/work/site", state.folder);
    Assert.isTrue(state.folderMissing);
    Assert.areEqual(JSON.stringify(json), JSON.stringify(state.toJson()));
  }

  @TestMethod
  public rejectsABlankFolderAndReportsMissingFieldsWithTheirPath(): void {
    Assert.throws(() => new AttachedFolderState(" ", true), ArgumentException);
    Assert.areEqual("$.folderMissing", Assert.throws(() => AttachedFolderState.fromJson({ folder: "/work/site" }), JsonException).path);
  }
}
