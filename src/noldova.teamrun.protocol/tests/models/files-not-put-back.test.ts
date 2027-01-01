/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FilesNotPutBack } from "@noldova/teamrun.protocol";

@TestClass
export class FilesNotPutBackTests {
  private static readonly json: object = { folder: "Files not put back", paths: ["menu.html", "images/map.png"] };

  @TestMethod
  public roundTripsThroughJson(): void {
    Assert.areEqual(JSON.stringify(FilesNotPutBackTests.json),
      JSON.stringify(FilesNotPutBack.fromReader(JsonReader.fromValue(FilesNotPutBackTests.json)).toJson()));
  }

  @TestMethod
  public tellsTheRestoredFolderItselfFromOneMadeInIt(): void {
    Assert.areEqual("true,false,false", [".", "Files not put back", "./a"].map(t => new FilesNotPutBack(t, []).isInPlace).join());
  }

  @TestMethod
  public rejectsInvalidArgumentsAndValuesWithTheirPath(): void {
    Assert.throws(() => new FilesNotPutBack(" ", []), ArgumentException);
    Assert.areEqual("$.folder", Assert.throws(() => FilesNotPutBack.fromReader(JsonReader.fromValue({ folder: " ", paths: [] })), JsonException).path);
    Assert.areEqual("$.paths", Assert.throws(() => FilesNotPutBack.fromReader(JsonReader.fromValue({ folder: "a", paths: null })), JsonException).path);
  }
}
