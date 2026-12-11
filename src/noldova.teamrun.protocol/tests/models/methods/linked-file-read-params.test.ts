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
import { LinkedFileReadParams } from "@noldova/teamrun.protocol";

@TestClass
export class LinkedFileReadParamsTests {
  @TestMethod
  public roundTripsThroughJson(): void {
    const json = { chatId: "c", path: "/home/a/app/documents/ARCHITECTURE.md" };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(LinkedFileReadParams.fromJson(json).toJson()));
  }

  @TestMethod
  public rejectsABlankChatOrPath(): void {
    Assert.throws(() => new LinkedFileReadParams(" ", "/a"), ArgumentException);
    Assert.throws(() => new LinkedFileReadParams("c", " "), ArgumentException);
  }

  @TestMethod
  public rejectsInvalidValuesWithTheirPath(): void {
    Assert.areEqual("$.path", Assert.throws(() => LinkedFileReadParams.fromJson({ chatId: "c", path: 7 }), JsonException).path);
  }
}
