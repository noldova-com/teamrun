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
import { DraftWrite } from "@noldova/teamrun.protocol";

@TestClass
export class DraftWriteTests {
  private static readonly json: object = {
    id: "write-1",
    revision: 2,
    attachments: [{ name: "notes.txt", mediaType: "text/plain", size: 4, path: "/notes.txt", width: null, height: null }]
  };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(DraftWriteTests.json), JSON.stringify(DraftWrite.fromJson(DraftWriteTests.json).toJson()));
  }

  @TestMethod
  public rejectsInvalidArguments(): void {
    Assert.throws(() => new DraftWrite(String.empty, 1, []), ArgumentException);
    for (const revision of [0, -1, 1.5])
      Assert.throws(() => new DraftWrite("write-1", revision, []), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.revision", Assert.throws(() => DraftWrite.fromJson({ ...DraftWriteTests.json, revision: "two" }), JsonException).path);
  }
}
