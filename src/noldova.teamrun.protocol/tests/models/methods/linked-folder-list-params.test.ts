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
import { LinkedFolderListParams } from "@noldova/teamrun.protocol";

@TestClass
export class LinkedFolderListParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { chatId: "c", paths: ["/home/a/app/icon-preview", "C:\\repo\\docs"], clicked: true };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(LinkedFolderListParams.fromJson(json).toJson()));
    Assert.areEqual(JSON.stringify({ chatId: "c", paths: [], clicked: false }), JSON.stringify(new LinkedFolderListParams("c", [], false).toJson()));
  }

  @TestMethod
  public rejectsABlankChatOrPath(): void {
    Assert.throws(() => new LinkedFolderListParams(" ", ["/a"], false), ArgumentException);
    Assert.throws(() => new LinkedFolderListParams("c", ["/a", " "], false), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.paths.1", Assert.throws(() => LinkedFolderListParams.fromJson({ chatId: "c", paths: ["/a", 7], clicked: false }), JsonException).path);
    Assert.areEqual("$.clicked", Assert.throws(() => LinkedFolderListParams.fromJson({ chatId: "c", paths: [] }), JsonException).path);
  }
}
