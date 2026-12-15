/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { Resources, TypedCallReader } from "@noldova/teamrun.providers";

@TestClass
export class TypedCallReaderTests {
  private static readonly KEYS: string = "hunter&<2>\"'\\é\nhunter";
  private static readonly MASK: string = CoreResources.maskedSecret;

  @TestMethod
  public tellsTheTypingToolWhoseRequiredFieldsAnInputHasAtLeast(): void {
    const inputs = [{ reference: "e1", text: "Ada", tab: "t1", submit: true }, "{\"terminal_id\":\"t1\",\"keys\":\"ls\"}", { text: "Ada", summary: "Types" },
      { actions: [{ action: "type", text: "Ada" }], summary: "Types" }, { actions: [{ action: "key", keys: "enter" }], summary: "Confirms" },
      { reference: "e1", text: 1 }, { reference: "e1" }, { reference: "e1", text: "Ada", also: 1 }, "Ada", null];

    Assert.areEqual(JSON.stringify(["browser_type", "terminal_write", "computer_type", "computer_batch", null, "browser_type",
      null, "browser_type", null, null]),
      JSON.stringify(inputs.map(t => TypedCallReader.nameFitting(t))));
    Assert.areEqual(JSON.stringify([{ a: 1 }, "{", 2]), JSON.stringify(["{\"a\":1}", "{", 2].map(t => TypedCallReader.parsed(t))));
  }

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
  @TestData("{\"terminal_id\":\"t1\",\"keys\":\"a\",\"explanation\":482913}")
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
    Assert.areEqual(cut, TypedCallReader.read(cut).input);
  }

  @TestMethod
  @TestData("{\"reference\":\"e1\",\"text\":\"hunter2\",\"submit\":\"hunter2\"}")
  @TestData("{\"reference\":\"e1\",\"text\":\"hunter2\",\"tab\":true}")
  @TestData("{\"ref\":\"e1\",\"text\":\"hunter2\"}")
  public keepsNothingOfAPagesInputThatIsntTheTools(json: string): void {
    const call = TypedCallReader.read(JSON.parse(json) as JsonValue, "browser_type");

    Assert.isNull(call.input);
    Assert.isNull(call.text);
    Assert.isTrue(TypedCallReader.isUnreadPage(call));
  }

  @TestMethod
  @TestData("use_tool", "{\"tool_name\":\"teamrun__terminal_write\",\"tool_input\":{\"terminal_id\":\"t1\",\"keys\":\"hunter2\"}}",
    "{\"tool_name\":\"teamrun__terminal_write\",\"tool_input\":{\"terminal_id\":\"t1\",\"keys\":\"••••••••\"}}")
  @TestData("use_tool", "{\"tool_name\":\"teamrun__terminal_write\",\"tool_input_file\":\"/tmp/hunter2\"}", "{\"tool_name\":\"teamrun__terminal_write\"}")
  @TestData("call_mcp_tool", "{\"ServerName\":\"teamrun\",\"ToolName\":\"terminal_write\",\"Arguments\":{\"terminal_id\":\"t1\",\"keys\":5}}",
    "{\"ServerName\":\"teamrun\",\"ToolName\":\"terminal_write\"}")
  @TestData("mcp", "{\"server\":\"teamrun\",\"tool\":\"terminal_write\",\"args\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"hunter2\\\"}\"}",
    "{\"server\":\"teamrun\",\"tool\":\"terminal_write\",\"args\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"••••••••\\\"}\"}")
  @TestData("mcp", "{\"tool\":\"teamrun_terminal_write\",\"args\":\"{\\\"terminal_id\\\":\\\"t1\\\",\\\"keys\\\":\\\"hunt\",\"note\":\"hunter2\"}",
    "{\"tool\":\"teamrun_terminal_write\"}")
  public readsACallThroughAToolThatCallsMcpTools(tool: string, json: string, expected: string): void {
    const call = TypedCallReader.read(JSON.parse(json) as JsonValue, tool);

    Assert.areEqual(expected, JSON.stringify(call.input));
    Assert.areEqual(expected, TypedCallReader.read(json, tool).input);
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
  @TestData("{\"input\":\"Compare this text with the API reference\"}", "other")
  @TestData("{\"params\":\"{\\\"reference\\\": \\\"e1\\\", \\\"text\\\": \\\"cut\"}", "other")
  @TestData("{\"reference\":\"RFC 1\",\"text\":\"Ada\"}", "other")
  @TestData("{\"name\":\"teamrun__terminal_write\",\"description\":\"Types keys\"}", "search")
  @TestData("{\"tool_name\":\"teamrun__terminal_write\",\"tool_input\":{\"terminal_id\":\"t1\",\"keys\":\"x\"}}", "search")
  @TestData("{\"tool\":\"terminal_write\",\"args\":\"x\"}", "mcp")
  @TestData("{\"tool\":\"teamrun_terminal_write in notes\",\"args\":\"x\"}", "mcp")
  @TestData("{\"search\":\"teamrun_terminal_write\"}", "mcp")
  @TestData("{\"server\":\"notes\",\"tool\":\"teamrun_terminal_write\",\"args\":\"x\"}", "mcp")
  @TestData("{\"calls\":[{\"terminal_id\":\"t1\",\"keys\":\"x\"}]}", "other")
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
  @TestData("teamrun__computer_type (text, summary)", "teamrun__computer_type")
  @TestData("teamrun-computer_batch(actions)", "teamrun-computer_batch")
  @TestData("teamrun__browser_type [reference, text]", "teamrun__browser_type")
  @TestData("computer_type (text, summary)", "computer_type")
  @TestData("teamrun__computer_type (playwright MCP Server)", "teamrun__computer_type")
  @TestData("browser_type (playwright MCP Server)", null)
  @TestData("playwright__browser_type (reference, text)", null)
  @TestData("teamrun__computer_types (text)", null)
  @TestData("teamrun__computer_type-all", null)
  @TestData("grep terminal_write", null)
  @TestData("terminal_write_all", null)
  public findsATypingToolsNameAtATextsStart(text: string, expected: string | null): void {
    Assert.areEqual(expected, TypedCallReader.nameIn(text));
  }

  @TestMethod
  public keepsAnOutputOnlyOfACallWhoseTypedTextIsAtHand(): void {
    const keys = TypedCallReader.read({ terminal_id: "t1", keys: "hunter2" }, "terminal_write");
    const page = TypedCallReader.read({ reference: "e1", text: "Ada" }, "browser_type");
    const unread = TypedCallReader.read({ reference: "e1", value: "Ada" }, "browser_type");
    const other = TypedCallReader.read({ path: "a" }, "read");

    Assert.areEqual(JSON.stringify(["The keys were sent.", "Typed Ada.", "Done.", "Typed Ada."]),
      JSON.stringify([keys, page, unread, other].map(t => TypedCallReader.outputOf(t, "Typed Ada.", false, false))));
    Assert.areEqual(JSON.stringify(["The call failed, so the keys may not have been sent.", "The call failed.", "The call failed.", "Bad Ada."]),
      JSON.stringify([keys, page, unread, other].map(t => TypedCallReader.outputOf(t, "Bad Ada.", true, false))));
    Assert.areEqual(JSON.stringify(["The keys weren't sent: the call was denied.", "The call failed.",
      "The call failed.", "Bad Ada."]),
      JSON.stringify([keys, page, unread, other].map(t => TypedCallReader.outputOf(t, "Bad Ada.", true, true))));
    Assert.areEqual(JSON.stringify(["", "", ""]), JSON.stringify([keys, page, unread].map(t => TypedCallReader.outputOf(t, "", false, false))));
  }

  @TestMethod
  public leavesOutWhatMayRepeatTheInputBesideIt(): void {
    const meta = { mcp: { server: "teamrun", keys: "hunter2", args: { key: "hunter2" } }, list: [{ keys: "hunter2", text: "kept" }, "a", 1] };

    Assert.areEqual(JSON.stringify({ mcp: { server: "teamrun" }, list: [{ text: "kept" }, "a", 1] }),
      JSON.stringify(TypedCallReader.withoutCopies(meta, "teamrun__terminal_write")));
    Assert.areEqual(JSON.stringify({ keys: "kept" }), JSON.stringify(TypedCallReader.withoutCopies({ keys: "kept", text: "Ada" }, "browser_type")));
  }

  @TestMethod
  public hidesTextTypedOnTheComputerInEachFormAnAgentSendsIt(): void {
    const input = { text: TypedCallReaderTests.KEYS, summary: "Types the name" };
    const json = JSON.stringify(input);
    const hidden = { text: TypedCallReaderTests.MASK, summary: "Types the name" };
    const go = json.replaceAll("&", "\\u0026").replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
    const python = json.replaceAll("é", "\\u00e9").replaceAll("\",\"", "\", \"");

    Assert.areEqual(JSON.stringify(hidden), JSON.stringify(TypedCallReader.read(input, "computer_type").input));
    for (const form of [json, go, python, JSON.stringify(input, null, 2)])
      Assert.areEqual(JSON.stringify(hidden), TypedCallReader.read(form, "mcp__teamrun__computer_type").input);
    Assert.isNull(TypedCallReader.read(input, "computer_type").text);
    Assert.isFalse(TypedCallReader.isUnreadPage(TypedCallReader.read(input, "computer_type")));
  }

  @TestMethod
  @TestData("computer_type", "{\"text\":\"sample-42\",\"summary\":\"Enter sample-42\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"text\":\"sample-42\"}],\"summary\":\"Enter sample-42\"}")
  @TestData("terminal_write", "{\"terminal_id\":\"t1\",\"keys\":\"sample-42\\r\",\"explanation\":\"Enter sample-42\"}")
  public hidesASummaryThatRepeatsTheTypedText(tool: string, json: string): void {
    const shown = JSON.stringify(TypedCallReader.read(JSON.parse(json) as JsonValue, tool).input);

    Assert.isFalse(shown.includes("sample-42"), shown);
    Assert.isTrue(shown.includes("Hidden, because it repeats the typed text."), shown);
    Assert.areEqual(shown, TypedCallReader.read(json, tool).input);
  }

  @TestMethod
  public hidesOnlyTheTypedTextOfABatch(): void {
    const others: readonly JsonObject[] = [{ action: "click", x: 1, y: 2, button: "left", count: 2, modifiers: "ctrl" }, { action: "click", control: "c1" },
      { action: "scroll", x: 1, y: 2, direction: "down", amount: 3 }, { action: "move", control: "c2" },
      { action: "drag", from: [1, 2], to: "c3", button: "left" }, { action: "key", keys: "ctrl+s", repeat: 2 }];
    const input = { actions: [...others, { action: "type", text: TypedCallReaderTests.KEYS }], summary: "Fills the form" };
    const hidden = { actions: [...others, { action: "type", text: TypedCallReaderTests.MASK }], summary: "Fills the form" };

    Assert.areEqual(JSON.stringify(hidden), JSON.stringify(TypedCallReader.read(input, "computer_batch").input));
    Assert.areEqual(JSON.stringify(hidden), TypedCallReader.read(JSON.stringify(input), "teamrun-computer_batch").input);
    Assert.isNull(TypedCallReader.read(input, "computer_batch").text);
  }

  @TestMethod
  @TestData("computer_type", "{\"text\":\"hunter2\"}")
  @TestData("computer_type", "{\"text\":[\"hunter2\"],\"summary\":\"a\"}")
  @TestData("computer_type", "{\"keys\":\"hunter2\",\"summary\":\"a\"}")
  @TestData("computer_type", "{\"text\":\"a\",\"summary\":\"a\",\"also\":\"hunter2\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"text\":\"hunter2\"}]}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"text\":\"a\"}],\"summary\":\"a\",\"also\":\"hunter2\"}")
  @TestData("computer_batch", "{\"actions\":{\"action\":\"type\",\"text\":\"hunter2\"},\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":\"hunter2\",\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[\"hunter2\"],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[[\"hunter2\"]],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"text\":\"hunter2\"}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"write\",\"text\":\"hunter2\"}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"keys\":\"hunter2\"}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"text\":482913}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"type\",\"text\":\"a\",\"summary\":\"hunter2\"}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"click\",\"x\":1,\"text\":\"hunter2\"}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"click\",\"x\":\"hunter2\"}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"key\",\"repeat\":1}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"drag\",\"to\":[1,\"hunter2\"]}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"drag\",\"to\":[1]}],\"summary\":\"a\"}")
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"drag\",\"to\":1}],\"summary\":\"a\"}")
  public keepsNothingOfAComputerCallWhoseInputIsntTheTools(tool: string, json: string): void {
    const call = TypedCallReader.read(JSON.parse(json) as JsonValue, tool);

    Assert.isNull(call.input);
    Assert.isTrue(call.isTyped);
    Assert.isNull(TypedCallReader.read(json, tool).input);
    Assert.isFalse(TypedCallReader.isUnreadPage(call));
  }

  @TestMethod
  @TestData("computer_batch", "{\"actions\":[{\"action\":\"click\",\"x\":1,\"y\":2},{\"action\":\"drag\",\"to\":[3,4]}],\"summary\":\"Opens it\"}")
  @TestData("use_tool", "{\"tool_name\":\"teamrun__computer_batch\",\"tool_input\":{\"actions\":[{\"action\":\"key\",\"keys\":\"f5\"}],\"summary\":\"Reloads\"}}")
  @TestData("computer_key", "{\"keys\":\"f5\",\"summary\":\"Reloads\"}")
  public leavesAComputerCallThatTypesNothingAsItCame(tool: string, json: string): void {
    const call = TypedCallReader.read(JSON.parse(json) as JsonValue, tool);

    Assert.areEqual(json, JSON.stringify(call.input));
    Assert.areEqual(json, TypedCallReader.read(json, tool).input);
    Assert.isFalse(call.isTyped);
    Assert.isTrue(TypedCallReader.keepsOutput(call));
  }

  @TestMethod
  @TestData("Refused (computer-use.passwordField): {0}The input was refused: the focused field is a password field, or may be one, as after a Tab or Enter.",
    "the focused field is a password field, or may be one.")
  @TestData("Refused (computer-use.focusUnknown): {0}The input was refused: the focused field couldn't be identified, and it may be a password field. "
    + "Click the field and try again, or ask the person.", "the focused field couldn't be identified, and it may be a password field.")
  @TestData("Refused (computer-use.secureInput): {0}The input was refused: an app has secure keyboard entry on.", "an app has secure keyboard entry on.")
  @TestData("Stale (computer-use.notForeground): {0}The input was refused: the target window isn't in front. Nothing was sent. "
    + "Take a new screenshot before acting again.", "the window isn't in front.")
  @TestData("Stale (computer-use.focusOutsideTarget): {0}The input was refused: the keyboard focus is outside the target window. Nothing was sent. "
    + "Take a new screenshot before acting again.", "the keyboard focus is outside the window.")
  @TestData("Denied: {0}The person didn't allow this input. Nothing was sent.", "the person didn't allow the input.")
  @TestData("Stopped: {0}The person stopped control before any input was sent. Wait for the person to resume it, and don't retry.",
    "the person stopped control.")
  @TestData("Stopped (computer-use.physicalInput): {0}The person used the pointer or the keyboard. Nothing was sent. "
    + "Wait for the person to resume control, and don't retry.", "the person used the pointer or the keyboard.")
  public saysWhyTheComputerTypedNothingOnlyForAReasonItMatchesAsAWhole(error: string, reason: string): void {
    const type = TypedCallReader.read({ text: "hunter2", summary: "a" }, "computer_type");
    const batch = TypedCallReader.read({ actions: [{ action: "type", text: "hunter2" }], summary: "a" }, "computer_batch");
    const alone = error.replace("{0}", "");
    const listed = error.replace("{0}", "1 of 3 actions ran; action 2 (type) failed: ");

    Assert.areEqual(`The text wasn't typed: ${reason}`, TypedCallReader.outputOf(type, alone, true, false));
    Assert.areEqual(`The batch stopped: ${reason}`, TypedCallReader.outputOf(batch, listed, true, false));
    Assert.areEqual("The call failed, so the text may not have been typed.", TypedCallReader.outputOf(type, `${alone} hunter2`, true, false));
    Assert.areEqual("The call failed, so some of the actions may not have run.", TypedCallReader.outputOf(batch, `hunter2 ${listed}`, true, false));
  }

  @TestMethod
  public keepsNoResultOfTextTypedOnTheComputer(): void {
    const type = TypedCallReader.read({ text: "hunter2", summary: "a" }, "computer_type");
    const batch = TypedCallReader.read({ actions: [{ action: "type", text: "hunter2" }], summary: "a" }, "computer_batch");
    const unread = TypedCallReader.read({ value: "hunter2" }, "computer_type");

    Assert.areEqual(JSON.stringify(["The text was typed.", "The actions ran.", "The text was typed."]),
      JSON.stringify([type, batch, unread].map(t => TypedCallReader.outputOf(t, "Typed hunter2.", false, false))));
    Assert.areEqual(JSON.stringify(["The text wasn't typed: the call was denied.", "The batch stopped: the call was denied."]),
      JSON.stringify([type, batch].map(t => TypedCallReader.outputOf(t, "Denied hunter2.", true, true))));
    Assert.areEqual(JSON.stringify([false, false, false, true]), JSON.stringify([type, batch, unread,
      TypedCallReader.read({ reference: "e1", text: "Ada" }, "browser_type")].map(t => TypedCallReader.keepsOutput(t))));
    Assert.areEqual(JSON.stringify({ server: "teamrun" }),
      JSON.stringify(TypedCallReader.withoutCopies({ server: "teamrun", actions: ["hunter2"], text: "hunter2" }, "computer_batch")));
  }

  @TestMethod
  public givesAnEndedRequestFixedWordsForATypingInputItCantRead(): void {
    const words = Resources.unreadTypedInput;
    const inputs = (input: JsonValue, tool: string): string => JSON.stringify([TypedCallReader.read(input, tool).endedInput]);

    Assert.areEqual(JSON.stringify([words]), inputs({ terminal_id: "t1", keys: 5 }, "terminal_write"));
    Assert.areEqual(JSON.stringify([words]), inputs("hunter2", "terminal_write"));
    Assert.areEqual(JSON.stringify([{ terminal_id: "t1", keys: "••••••••" }]), inputs({ terminal_id: "t1", keys: "hunter2" }, "terminal_write"));
    const routed = { tool_name: "teamrun__terminal_write", tool_input: { keys: ["hunter2"] } };
    Assert.areEqual(JSON.stringify([{ ...routed, tool_input: words }]), inputs(routed, "use_tool"));
    Assert.areEqual(JSON.stringify([JSON.stringify({ ...routed, tool_input: words })]), inputs(JSON.stringify(routed), "use_tool"));
  }
}
