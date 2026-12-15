/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources, TypedInput } from "@noldova/teamrun.core";

@TestClass
export class TypedInputTests {
  private static readonly mask: string = Resources.maskedSecret;

  @TestMethod
  @TestData("{\"tool\":\"mcp__teamrun__terminal_write\",\"input\":{\"terminal_id\":\"t1\",\"keys\":\"hunter2\\r\"},\"output\":\"Received {\\\"keys\\\":\\\"hunter2\\\\r\\\"}\"}")
  @TestData("{\"tool\":\"terminal_write\",\"input\":{\"terminal_id\":\"t1\",\"keys\":\"hunter2\"},\"isError\":true}")
  @TestData("{\"tool\":\"other\",\"rawInput\":{\"tool_name\":\"x\",\"tool_input\":{\"keys\":\"hunter2\\r\",\"terminal_id\":\"t1\"}}}")
  @TestData("{\"tool\":\"other\",\"rawInput\":{\"arguments\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"hunter2\\\\r\\\"}\"}}")
  @TestData("{\"tool\":\"other\",\"content\":[{\"call\":{\"reference\":\"e9\",\"text\":\"hunter2\"}}]}")
  @TestData("{\"servedTool\":\"browser_type\",\"servedInput\":{\"text\":\"hunter2\"}}")
  public findsWhatWasTypedWhateverTheStepCallsTheToolAndMasksItEverywhere(json: string): void {
    const payload: JsonObject = JSON.parse(json);
    const typed = TypedInput.of(payload);
    const masked = JSON.stringify(typed?.object(payload));

    Assert.areEqual(JSON.stringify([true, false, true]), JSON.stringify([json.includes("hunter2"), masked.includes("hunter2"), masked.includes(TypedInputTests.mask)]));
  }

  @TestMethod
  @TestData("{\"tool\":\"terminal_run\",\"input\":{\"terminal_id\":\"t1\",\"command\":\"ls\"}}")
  @TestData("{\"tool\":\"other\",\"input\":{\"keys\":\"a\"}}")
  @TestData("{\"tool\":\"other\",\"input\":{\"terminal_id\":\"t1\",\"keys\":7}}")
  @TestData("{\"servedTool\":\"browser_wait_for\",\"servedInput\":{\"text\":\"Plans\"}}")
  @TestData("{\"servedTool\":\"browser_type\"}")
  @TestData("{\"output\":\"{terminal_id keys\",\"input\":null}")
  public findsNothingInAStepThatTypedNothing(json: string): void {
    Assert.isNull(TypedInput.of(JSON.parse(json)));
  }

  @TestMethod
  public keepsTheStepsOwnFieldsAndMasksShortKeysOnlyAsAWholeWord(): void {
    const payload: JsonObject = { tool: "y", status: "y", type: "y", kind: "y", input: { terminal_id: "t1", keys: "y\r" }, output: "Sent the keys: y, 3", count: 3 };

    Assert.areEqual(JSON.stringify({ ...payload, input: { terminal_id: "t1", keys: TypedInputTests.mask }, output: `Sent the keys: ${TypedInputTests.mask}, 3` }),
      JSON.stringify(TypedInput.of(payload)?.object(payload)));
  }

  @TestMethod
  public masksEachPartBetweenControlCharactersAsItIsAndAsJsonWritesIt(): void {
    const typed = new TypedInput(["sudo login\r pa\"ss1 \r", "\r"]);

    Assert.areEqual(JSON.stringify(["sudo login", "pa\\\"ss1", "pa\"ss1"]), JSON.stringify(typed.secrets));
    Assert.areEqual(`${TypedInputTests.mask} then ${TypedInputTests.mask} or ${TypedInputTests.mask}`, typed.text("sudo login then pa\"ss1 or pa\\\"ss1"));
  }

  @TestMethod
  @TestData("write hunt", "write ••••••••")
  @TestData("write hunter…", "write ••••••••…")
  @TestData("write hunter...", "write ••••••••...")
  @TestData("write hun", "write hun")
  @TestData("hunted down", "hunted down")
  public masksTypedTextCutShortAtATextsEnd(text: string, expected: string): void {
    Assert.areEqual(expected, new TypedInput(["hunter2"]).text(text));
  }
}
