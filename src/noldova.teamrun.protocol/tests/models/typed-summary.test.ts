/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, TypedSummary } from "@noldova/teamrun.protocol";

@TestClass
export class TypedSummaryTests {
  @TestMethod
  @TestData("computer_type", "{\"text\":\"sample-42\",\"summary\":\"Enter sample-42\"}", "summary")
  @TestData("computer_type", "{\"text\":\" sample-42\\n\",\"summary\":\"sample-42\"}", "summary")
  @TestData("computer_type", "{\"text\":\"a&<\\\"\\\\é\",\"summary\":\"Types a&<\\\"\\\\é there\"}", "summary")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"text\":\"Ada\"},{\"action\":\"key\",\"keys\":\"tab\"},"
    + "{\"action\":\"type\",\"text\":\"sample-42\"}],\"summary\":\"Signs in with sample-42\"}", "summary")
  @TestData("terminal_write", "{\"terminal_id\":\"t1\",\"keys\":\"\\u0015sample-42\\r\",\"explanation\":\"Sends sample-42\"}", "explanation")
  public hidesASummaryThatRepeatsTheTypedText(tool: string, json: string, field: string): void {
    const input = JSON.parse(json) as JsonObject;

    Assert.areEqual(JSON.stringify({ ...input, [field]: Resources.hiddenSummary }), JSON.stringify(TypedSummary.hideIn(tool, input)));
  }

  @TestMethod
  @TestData("computer_type", "{\"text\":\"sample-42\",\"summary\":\"Enters the code\"}")
  @TestData("computer_type", "{\"text\":\" \\n\",\"summary\":\"Adds a line\"}")
  @TestData("computer_type", "{\"text\":\"sample-42\"}")
  @TestData("computer_type", "{\"text\":\"••••••••\",\"summary\":\"Hidden, because it repeats the typed text.\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"key\",\"keys\":\"f5\"},\"f5\"],\"summary\":\"Presses f5\"}")
  @TestData("terminal_run", "{\"command\":\"npm test\",\"explanation\":\"Runs npm test\"}")
  @TestData("browser_type", "{\"reference\":\"e1\",\"text\":\"Ada\",\"tab\":\"Ada\"}")
  public leavesEveryOtherInputAsItCame(tool: string, json: string): void {
    Assert.areEqual(json, JSON.stringify(TypedSummary.hideIn(tool, JSON.parse(json) as JsonObject)));
  }
}
