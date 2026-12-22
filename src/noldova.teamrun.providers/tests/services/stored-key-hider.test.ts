/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { StoredKeyHider } from "@noldova/teamrun.providers";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

@TestClass
export class StoredKeyHiderTests {
  private static readonly KEYS: string = "hunter \"2\"\r";
  private static readonly TEXT: string = "hunter \"2\"";
  private static readonly MASK: string = ProtocolResources.maskedText;
  private static readonly INPUT: JsonObject = { terminal_id: "t1", keys: StoredKeyHiderTests.KEYS, explanation: `Send ${StoredKeyHiderTests.TEXT}` };
  private static readonly HIDDEN: JsonObject = { terminal_id: "t1", keys: StoredKeyHiderTests.MASK, explanation: `Send ${StoredKeyHiderTests.MASK}` };

  @TestMethod
  public hidesTheKeysAndTheirRepeatsInAStepOfEachShape(): void {
    const output = `$ ${StoredKeyHiderTests.TEXT}\nok`;
    const hiddenOutput = `$ ${StoredKeyHiderTests.MASK}\nok`;
    const { INPUT, HIDDEN } = StoredKeyHiderTests;
    const shapes: readonly [string, JsonObject, JsonObject][] = [
      ["terminal_write", { tool: "terminal_write", input: INPUT, output }, { tool: "terminal_write", input: HIDDEN, output: hiddenOutput }],
      ["mcp", { tool: "mcp", input: { server: "teamrun", tool: "terminal_write", args: JSON.stringify(INPUT) }, output },
        { tool: "mcp", input: { server: "teamrun", tool: "terminal_write", args: JSON.stringify(HIDDEN) }, output: hiddenOutput }],
      ["terminal_write", { server: "teamrun", tool: "terminal_write", arguments: INPUT }, { server: "teamrun", tool: "terminal_write", arguments: HIDDEN }],
      ["teamrun-terminal_write", { toolCallId: "u", status: "completed", rawInput: INPUT, content: [{ type: "content", text: output }] },
        { toolCallId: "u", status: "completed", rawInput: HIDDEN, content: [{ type: "content", text: hiddenOutput }] }],
      ["use_tool", { toolCallId: "u", rawInput: { tool_name: "teamrun__terminal_write", tool_input: INPUT } },
        { toolCallId: "u", rawInput: { tool_name: "teamrun__terminal_write", tool_input: HIDDEN } }],
      ["use_tool", { toolCallId: "u", rawInput: JSON.stringify({ tool_input: INPUT, tool_name: "teamrun__terminal_write" }) },
        { toolCallId: "u", rawInput: JSON.stringify({ tool_input: HIDDEN, tool_name: "teamrun__terminal_write" }) }],
      ["Tool", { toolCallId: "u", rawInput: INPUT }, { toolCallId: "u", rawInput: HIDDEN }]
    ];

    for (const [title, payload, hidden] of shapes)
      Assert.areEqual(StoredKeyHiderTests.stepOf(title, hidden), StoredKeyHiderTests.hide(title, payload), title);
  }

  @TestMethod
  @TestData("quotes and Enter", "hunter \\\"2\\\"\\r", "$ hunter \"2\"\nok\n(exit 0)", "$ ••••••••\nok\n(exit 0)")
  @TestData("short keys", "yes\\r", "yes", "yes")
  @TestData("text that isn't JSON's", "C:\\work", "C:\\work> ok", "••••••••> ok")
  public hidesTheKeysOfAnOldCommandStep(_: string, command: string, output: string, hiddenOutput: string): void {
    const { MASK } = StoredKeyHiderTests;
    const payload = { toolUseId: "u", tool: "terminal_write", command, terminalId: "t1", terminalTitle: "zsh", exitCode: null, status: "completed", title: "Sent keys to zsh" };

    Assert.areEqual(StoredKeyHiderTests.stepOf(`$ ${MASK}\n${hiddenOutput}`, { ...payload, command: MASK }), StoredKeyHiderTests.hide(`$ ${command}\n${output}`, payload));
  }

  @TestMethod
  @TestData("a call without keys", "terminal_write", "terminal_write", "t1")
  @TestData("hidden keys", "terminal_write", "••••••••", "t1")
  @TestData("only Enter", "terminal_write", "\\r", "t1")
  @TestData("a command that was run", "terminal_run", "npm test", "t1")
  @TestData("another tool's command", "Bash", "npm test", null)
  public leavesAnOldCommandStepWithoutKeysToHide(_: string, tool: string, command: string, terminalId: string | null): void {
    Assert.isNull(new StoredKeyHider().hideStep({ sequence: 0, kind: "Command", text: `$ ${command}\nok`, payload: { tool, command, terminalId } }));
  }

  @TestMethod
  public keepsTheTextOfAnOldCommandStepThatDoesntShowTheCommand(): void {
    const { MASK } = StoredKeyHiderTests;
    const payload = { tool: "terminal_write", command: "yes", terminalId: "t1" };

    Assert.areEqual(StoredKeyHiderTests.stepOf("$ yes please", { ...payload, command: MASK }), StoredKeyHiderTests.hide("$ yes please", payload));
    Assert.areEqual(StoredKeyHiderTests.stepOf(`$ ${MASK}`, { ...payload, command: MASK }), StoredKeyHiderTests.hide("$ yes", payload));
  }

  @TestMethod
  public keepsTheOtherCharactersOfAnInputWrittenAsText(): void {
    const written = "{ \"terminal_id\" : \"t1\", \"keys\" : \"caf\\u00e9 \\u003c1\\u003e\", \"explanation\": \"keys\" }";

    Assert.areEqual(StoredKeyHiderTests.stepOf("terminal_write",
      { tool: "terminal_write", input: `{ "terminal_id" : "t1", "keys" : "${StoredKeyHiderTests.MASK}", "explanation": "keys" }` }),
    StoredKeyHiderTests.hide("terminal_write", { tool: "terminal_write", input: written }));
  }

  @TestMethod
  public hidesTheKeysOfACallWithAFieldTooMany(): void {
    Assert.areEqual(StoredKeyHiderTests.stepOf("terminal_write", { tool: "terminal_write", input: { terminal_id: "t1", keys: StoredKeyHiderTests.MASK, extra: 1 } }),
      StoredKeyHiderTests.hide("terminal_write", { tool: "terminal_write", input: { terminal_id: "t1", keys: "hunter", extra: 1 } }));
  }

  @TestMethod
  public hidesShortKeysOnlyInTheirField(): void {
    Assert.areEqual(StoredKeyHiderTests.stepOf("terminal_write", { tool: "terminal_write", input: { terminal_id: "t1", keys: StoredKeyHiderTests.MASK }, output: "yes" }),
      StoredKeyHiderTests.hide("terminal_write", { tool: "terminal_write", input: { terminal_id: "t1", keys: "yes\r" }, output: "yes" }));
  }

  @TestMethod
  public leavesNamesStatesAndIdsThatEqualTheKeys(): void {
    const payload = { toolCallId: "completed", status: "completed", title: "terminal_write", rawInput: { terminal_id: "completed", keys: "completed" }, output: "completed" };

    Assert.areEqual(StoredKeyHiderTests.stepOf("terminal_write",
      { ...payload, rawInput: { terminal_id: "completed", keys: StoredKeyHiderTests.MASK }, output: StoredKeyHiderTests.MASK }),
    StoredKeyHiderTests.hide("terminal_write", payload));
  }

  @TestMethod
  @TestData("page text", { tool: "mcp__teamrun__browser_type", input: { tab: "t", reference: "e1", text: "hunter", submit: true } })
  @TestData("computer text", { tool: "mcp__teamrun__computer_type", input: { summary: "Fill", text: "hunter" } })
  @TestData("another server's tool", { tool: "mcp__other__terminal_write", input: { terminal_id: "t1", keys: "hunter" } })
  @TestData("a command that names the tool", { tool: "Bash", input: { command: "grep terminal_write notes.md" } })
  @TestData("hidden keys", { tool: "terminal_write", input: { terminal_id: "t1", keys: "••••••••" }, output: "ok" })
  @TestData("only Enter", { tool: "terminal_write", input: { terminal_id: "t1", keys: "\r" } })
  @TestData("no payload", null)
  public leavesAStepWithoutTerminalKeysToHide(_: string, payload: JsonValue): void {
    Assert.isNull(new StoredKeyHider().hideStep({ sequence: 0, kind: "Note", text: "Step", payload }));
  }

  @TestMethod
  public hidesTheKeysOfARequestOfEachShape(): void {
    const { INPUT, HIDDEN, KEYS, MASK } = StoredKeyHiderTests;
    const shapes: readonly [JsonObject, JsonObject][] = [
      [{ module: "terminal", details: [{ label: "Keys", kind: "Code", value: KEYS }, { label: "Why", kind: "Text", value: "To go on" }], servedTool: "terminal_write", servedInput: INPUT },
        { module: "terminal", details: [{ label: "Keys", kind: "Code", value: MASK }, { label: "Why", kind: "Text", value: "To go on" }], servedTool: "terminal_write", servedInput: HIDDEN }],
      [{ module: "terminal", details: [{ label: "Keys", kind: "Code", value: KEYS }] }, { module: "terminal", details: [{ label: "Keys", kind: "Code", value: MASK }] }],
      [{ tool: "mcp__teamrun__terminal_write", input: INPUT }, { tool: "mcp__teamrun__terminal_write", input: HIDDEN }],
      [{ server: "teamrun", message: "Allow the teamrun MCP server to run tool \"terminal_write\"?", tool: null, arguments: INPUT },
        { server: "teamrun", message: "Allow the teamrun MCP server to run tool \"terminal_write\"?", tool: null, arguments: HIDDEN }],
      [{ sessionId: "s", toolCall: { toolCallId: "u", title: "teamrun-terminal_write", rawInput: INPUT } },
        { sessionId: "s", toolCall: { toolCallId: "u", title: "teamrun-terminal_write", rawInput: HIDDEN } }]
    ];

    for (const [payload, hidden] of shapes)
      Assert.areEqual(JSON.stringify({ id: "a1", summary: `Send ${MASK}`, payload: hidden }),
        JSON.stringify(new StoredKeyHider().hideRequest({ id: "a1", summary: `Send ${StoredKeyHiderTests.TEXT}`, payload })), JSON.stringify(hidden));
  }

  @TestMethod
  public leavesARequestWithoutTerminalKeys(): void {
    const payloads: readonly JsonValue[] = [null, { tool: "Bash", input: { command: "ls" } }, { module: "browser", details: [{ label: "Text", value: "hunter" }] },
      { module: "terminal", details: [{ label: "Command", value: "npm test" }], servedTool: "terminal_run", servedInput: { command: "npm test" } }];

    for (const payload of payloads)
      Assert.isNull(new StoredKeyHider().hideRequest({ id: "a1", payload }), JSON.stringify(payload));
  }

  private static hide(title: string, payload: JsonObject): string {
    return JSON.stringify(new StoredKeyHider().hideStep({ sequence: 0, kind: "Note", text: title, payload }));
  }

  private static stepOf(title: string, payload: JsonObject): string {
    return JSON.stringify({ sequence: 0, kind: "Note", text: title, payload });
  }
}
