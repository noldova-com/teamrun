/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SummaryText } from "@noldova/teamrun.providers";

@TestClass
export class SummaryTextTests {
  @TestMethod
  public keepsTextUpToItsLengthAndMarksACut(): void {
    Assert.areEqual("a".repeat(500), SummaryText.cut("a".repeat(500)));
    Assert.areEqual(`${"a".repeat(499)}…`, SummaryText.cut("a".repeat(501)));
    Assert.areEqual("abc", SummaryText.cut("abc", 3));
    Assert.areEqual("ab…", SummaryText.cut("abcd", 3));
  }

  @TestMethod
  public listsAnInputsFirstValuesAndMarksTheRest(): void {
    Assert.areEqual(String.empty, SummaryText.ofValues(JsonReader.fromValue({})));
    Assert.areEqual("path: a.ts, limit: 20, all: false, range: {\"from\":1}",
      SummaryText.ofValues(JsonReader.fromValue({ path: "a.ts", limit: 20, all: false, range: { from: 1 } })));
    Assert.areEqual("a: 1, b: 2, c: 3, d: null, …", SummaryText.ofValues(JsonReader.fromValue({ a: 1, b: 2, c: 3, d: null, e: 5 })));
    Assert.areEqual(`text: ${"t".repeat(199)}…`, SummaryText.ofValues(JsonReader.fromValue({ text: "t".repeat(201) })));
  }

  @TestMethod
  public listsOnlyTheKeysOfAnInputThatCanCarryASecret(): void {
    Assert.areEqual("element, text, submit", SummaryText.ofValues(JsonReader.fromValue({ element: { ref: "e1" }, text: "p".repeat(300), submit: true }), true));
    Assert.areEqual("a, b, c, d, …", SummaryText.ofValues(JsonReader.fromValue({ a: "1", b: "2", c: "3", d: "4", e: "5" }), true));
  }

  @TestMethod
  public tellsTeamRunsToolsThatCanCarryASecretByEitherName(): void {
    Assert.isTrue(SummaryText.isSecretTool("browser_type"));
    Assert.isTrue(SummaryText.isSecretTool("terminal_write"));
    Assert.isTrue(SummaryText.isSecretTool("mcp__teamrun__browser_type"));
    Assert.isTrue(SummaryText.isSecretTool("mcp__teamrun__terminal_write"));
    Assert.isTrue(SummaryText.isSecretTool("mcp__teamrun__computer_type"));
    Assert.isTrue(SummaryText.isSecretTool("computer_batch"));
    Assert.isFalse(SummaryText.isSecretTool("mcp__teamrun__browser_navigate"));
    Assert.isFalse(SummaryText.isSecretTool("mcp__other__browser_type"));
    Assert.isFalse(SummaryText.isSecretTool("terminal_run"));
  }
}
