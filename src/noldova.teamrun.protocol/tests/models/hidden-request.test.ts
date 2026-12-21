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
import { HiddenRequest } from "@noldova/teamrun.protocol";

@TestClass
export class HiddenRequestTests {
  @TestMethod
  public readsWhatItWritesAndRefusesABlankSummary(): void {
    const json = { summary: "terminal_write", payload: { tool: "terminal_write", input: null } };

    Assert.areEqual(JSON.stringify(json), JSON.stringify(HiddenRequest.fromReader(JsonReader.fromValue(json)).toJson()));
    Assert.throws(() => HiddenRequest.fromReader(JsonReader.fromValue({ summary: "terminal_write" })), JsonException);
    Assert.areEqual("summary", Assert.throws(() => new HiddenRequest(" ", null), ArgumentException).parameterName);
  }
}
