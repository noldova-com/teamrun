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
import { TeammateDocument } from "@noldova/teamrun.protocol";

@TestClass
export class TeammateDocumentTests {
  @TestMethod
  public roundTripsThroughJsonAndNamesABadValuesPath(): void {
    const document = new TeammateDocument("notes/plan.md", "c1", "2026-12-10T08:00:00.000Z");

    const read = TeammateDocument.fromJson(document.toJson());
    const bad = Assert.throws(() => TeammateDocument.fromJson({ ...document.toJson(), chatId: " " }, "$.documents.0"), JsonException);

    Assert.areEqual(JSON.stringify(document.toJson()), JSON.stringify(read.toJson()));
    Assert.areEqual("$.documents.0.chatId", bad.path);
  }
}
