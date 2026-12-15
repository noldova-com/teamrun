/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { TypedCallReader } from "@noldova/teamrun.providers";

@TestClass
export class TypedCallReaderTests {
  private static readonly KEYS: string = "hunter&<2>\"'\\é\nhunter";
  private static readonly MASK: string = CoreResources.maskedSecret;

  @TestMethod
  public hidesKeysInAnObjectAndInTheJsonEachLanguageWrites(): void {
    const input = { terminal_id: "t1", keys: TypedCallReaderTests.KEYS, explanation: "Signs in" };
    const json = JSON.stringify(input);
    const hidden = { terminal_id: "t1", keys: TypedCallReaderTests.MASK, explanation: "Signs in" };
    const go = json.replaceAll("&", "\\u0026").replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
    const python = json.replaceAll("é", "\\u00e9").replaceAll("\",\"", "\", \"");

    Assert.areEqual(JSON.stringify(hidden), JSON.stringify(TypedCallReader.read(input, "terminal_write").input));
    for (const form of [json, go, python, JSON.stringify(input, null, 2)])
      Assert.areEqual(JSON.stringify(hidden), TypedCallReader.read(form, "terminal_write").input);
    Assert.areEqual(JSON.stringify(JSON.stringify(hidden)), TypedCallReader.read(JSON.stringify(json), "terminal_write").input);
    Assert.isNull(TypedCallReader.read(input, "terminal_write").text);
  }

  @TestMethod
  public hidesAPagesTextAndGivesItApart(): void {
    const call = TypedCallReader.read({ reference: "e9", text: TypedCallReaderTests.KEYS, submit: true, tab: "2" }, "mcp__teamrun__browser_type");

    Assert.areEqual(JSON.stringify({ reference: "e9", text: TypedCallReaderTests.MASK, submit: true, tab: "2" }), JSON.stringify(call.input));
    Assert.areEqual(TypedCallReaderTests.KEYS, call.text);
    Assert.areEqual("mcp__teamrun__browser_type", call.name);
    Assert.isTrue(call.isTyped);
  }

  @TestMethod
  @TestData("{\"keys\":\"hunter2\"}")
  @TestData("{\"terminal_id\":\"t1\",\"key\":\"hunter2\"}")
  @TestData("{\"terminalId\":\"t1\",\"keys\":\"hunter2\"}")
  @TestData("{\"terminal_id\":1,\"keys\":\"hunter2\"}")
  @TestData("{\"terminal_id\":\"t1\",\"keys\":[\"hunter2\"]}")
  @TestData("{\"terminal_id\":\"t1\",\"keys\":482913}")
  @TestData("{\"terminal_id\":\"t1\",\"keys\":\"a\",\"also\":\"hunter2\"}")
  @TestData("{\"terminal_id\":\"t1\",\"keys\":\"a\",\"explanation\":{\"hunter2\":1}}")
  @TestData("{\"\":\"hunter2\"}")
  @TestData("[\"hunter2\"]")
  @TestData("\"hunter2\"")
  @TestData("482913")
  @TestData("null")
  public keepsNothingOfANamedCallWhoseInputIsntTheTools(json: string): void {
    const input = JSON.parse(json) as JsonValue;

    Assert.isNull(TypedCallReader.read(input, "terminal_write").input);
    Assert.isNull(TypedCallReader.read(json, "teamrun-terminal_write").input);
    Assert.isTrue(TypedCallReader.read(input, "terminal_write").isTyped);
  }

  @TestMethod
  public keepsNothingOfAnInputCutShort(): void {
    const cut = JSON.stringify({ terminal_id: "t1", keys: "hunter2".repeat(1000) }).slice(0, 6000);

    Assert.isNull(TypedCallReader.read(cut, "terminal_write").input);
    Assert.isNull(TypedCallReader.read(cut).input);
    Assert.areEqual("terminal_write", TypedCallReader.read(cut).name);
    Assert.areEqual("{\"args\":null}", JSON.stringify(TypedCallReader.read({ args: cut }).input));
  }

  @TestMethod
  @TestData("{\"tool_name\":\"teamrun__terminal_write\",\"tool_input\":{\"terminal_id\":\"t1\",\"keys\":\"hunter2\"}}",
    "{\"tool_name\":\"teamrun__terminal_write\",\"tool_input\":{\"terminal_id\":\"t1\",\"keys\":\"••••••••\"}}")
  @TestData("{\"server\":\"teamrun\",\"tool\":\"terminal_write\",\"args\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"hunter2\\\"}\"}",
    "{\"server\":\"teamrun\",\"tool\":\"terminal_write\",\"args\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"••••••••\\\"}\"}")
  @TestData("{\"ServerName\":\"teamrun\",\"ToolName\":\"terminal_write\",\"Arguments\":{\"terminal_id\":\"t1\",\"keys\":5}}",
    "{\"ServerName\":\"teamrun\",\"ToolName\":\"terminal_write\"}")
  @TestData("{\"tool\":\"teamrun_terminal_write\",\"args\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"hunt\",\"note\":\"hunter2\"}",
    "{\"tool\":\"teamrun_terminal_write\"}")
  @TestData("{\"tool_name\":\"terminal_write\",\"tool_input_file\":\"/tmp/hunter2\"}", "{\"tool_name\":\"terminal_write\"}")
  @TestData("{\"calls\":[{\"terminal_id\":\"t1\",\"keys\":\"hunter2\"},{\"path\":\"a\"}]}",
    "{\"calls\":[{\"terminal_id\":\"t1\",\"keys\":\"••••••••\"},{\"path\":\"a\"}]}")
  @TestData("{\"terminal_id\":\"t1\",\"keys\":\"hunter2\",\"other\":true}", "{\"terminal_id\":\"t1\",\"keys\":\"••••••••\",\"other\":true}")
  @TestData("{\"terminal_id\":\"t1\",\"keys\":5}", "null")
  public readsACallWrappedAsAgentsWrapIt(json: string, expected: string): void {
    const call = TypedCallReader.read(JSON.parse(json) as JsonValue, "mcp");

    Assert.areEqual(expected, JSON.stringify(call.input));
    Assert.isTrue(call.isTyped);
  }

  @TestMethod
  @TestData("{\"path\":\"a.ts\",\"content\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"x\\\"}\"}", "write")
  @TestData("{\"pattern\":\"terminal_write\"}", "grep")
  @TestData("{\"command\":\"grep -r terminal_write src\"}", "bash")
  @TestData("{\"server\":\"playwright\",\"tool\":\"browser_type\",\"args\":{\"ref\":\"e1\",\"text\":\"Ada\"}}", "mcp")
  @TestData("{\"ref\":\"e1\",\"text\":\"Ada\"}", "mcp__playwright__browser_type")
  @TestData("{\"ref\":\"e1\",\"text\":\"Ada\"}", "browser_type (playwright MCP Server)")
  @TestData("{\"terminal_id\":\"t1\",\"command\":\"npm test\"}", "terminal_run")
  @TestData("{\"args\":\"not json\",\"n\":null,\"list\":[1,\"a\",{\"b\":false}]}", "other")
  @TestData("\"plain\"", "terminal_writes")
  @TestData("[{\"a\":1}]", "other")
  public leavesEveryOtherCallAsItCame(json: string, tool: string): void {
    const input = JSON.parse(json) as JsonValue;
    const call = TypedCallReader.read(input, tool);

    Assert.areEqual(json, JSON.stringify(call.input));
    Assert.areEqual(json, TypedCallReader.read(json, tool).input);
    Assert.isFalse(call.isTyped);
    Assert.isNull(call.text);
  }

  @TestMethod
  @TestData("terminal_write", "terminal_write")
  @TestData("teamrun__terminal_write: {\"keys\":\"hunter2\"}", "teamrun__terminal_write")
  @TestData("teamrun-browser_type", "teamrun-browser_type")
  @TestData("mcp__teamrun__terminal_write", "mcp__teamrun__terminal_write")
  @TestData("MCP: teamrun/terminal_write", "MCP: teamrun/terminal_write")
  @TestData("terminal_write (teamrun MCP Server)", "terminal_write")
  @TestData("grep terminal_write", null)
  @TestData("terminal_write_all", null)
  public findsATypingToolsNameAtATextsStart(text: string, expected: string | null): void {
    Assert.areEqual(expected, TypedCallReader.nameIn(text));
  }

  @TestMethod
  @TestData("Unavailable (terminal.lineInUse): Terminal t1 is busy.\nhunter2", "Unavailable (terminal.lineInUse): Terminal t1 is busy.")
  @TestData("Refused (terminal.invalidInput): hunter2", "The call failed.")
  @TestData("Invalid arguments: {\"keys\":\"hunter2\"}", "The call failed.")
  @TestData("", "The call failed.")
  public keepsOnlyAModulesOwnRefusalOfAFailure(text: string, expected: string): void {
    Assert.areEqual(expected, TypedCallReader.failureOf(text));
  }
}
