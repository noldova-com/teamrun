/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { AcpMcpTool, AcpTypedCall } from "@noldova/teamrun.providers";

@TestClass
export class AcpTypedCallTests {
  private static readonly INPUT: JsonObject = { terminal_id: "t1", keys: "hunter2" };
  private static readonly HIDDEN: JsonObject = { terminal_id: "t1", keys: CoreResources.maskedSecret };

  @TestMethod
  public namesTheCallByItsToolAndKeepsNoOutputOfATerminalWrite(): void {
    const call = { status: "pending", title: "terminal_write: hunter2", rawInput: AcpTypedCallTests.INPUT, content: [{ text: "hunter2" }] };
    const pending = AcpTypedCall.read(call, null, undefined);
    const done = AcpTypedCall.read({ ...call, status: "completed", rawOutput: "Sent." }, null, undefined);

    Assert.areEqual(JSON.stringify({ status: "pending", title: "terminal_write", rawInput: AcpTypedCallTests.HIDDEN }),
      JSON.stringify(pending.tool));
    Assert.areEqual(JSON.stringify({ status: "completed", title: "terminal_write", rawInput: AcpTypedCallTests.HIDDEN,
      rawOutput: "The keys were sent." }), JSON.stringify(done.tool));
  }

  @TestMethod
  public keepsOnlyTheCallsIdAcpsOwnValuesAndTheNamesThatTellItsTool(): void {
    const copy = JSON.stringify(AcpTypedCallTests.INPUT);
    const meta = { "x.ai/tool": { name: "use_tool", label: "hunter2" },
      "gemini-cli": { mcp: { server_name: "teamrun", tool_name: "terminal_write", args: copy } } };
    const kept = { sessionUpdate: "tool_call", toolCallId: "a", status: "in_progress", kind: "other",
      title: "terminal_write", rawInput: AcpTypedCallTests.HIDDEN };
    const call = { ...kept, title: "terminal_write: hunter2", rawInput: AcpTypedCallTests.INPUT, args: copy, locations: [{ path: "hunter2" }], count: 2 };
    const names = { "x.ai/tool": { name: "use_tool" }, "gemini-cli": { mcp: { server_name: "teamrun", tool_name: "terminal_write" } } };

    Assert.areEqual(JSON.stringify({ ...kept, _meta: names }),
      JSON.stringify(AcpTypedCall.read({ ...call, _meta: { ...meta, note: copy } }, null, undefined).tool));
    for (const _meta of ["hunter2", ["hunter2"], { name: "hunter2" }, { "x.ai/tool": copy }, { hunter2: "teamrun" }, null])
      Assert.areEqual(JSON.stringify(kept), JSON.stringify(AcpTypedCall.read({ ...call, _meta }, null, undefined).tool));
    Assert.areEqual(JSON.stringify({ title: "terminal_write" }), JSON.stringify(AcpTypedCall.read(
      { title: "terminal_write", sessionUpdate: "hunter2", toolCallId: 1, status: "hunter2", kind: "hunter2" }, null, undefined).tool));
    Assert.areEqual(JSON.stringify({ toolCallId: "a", title: "An earlier step" }),
      JSON.stringify(AcpTypedCall.late({ toolCallId: "a", status: "hunter2", kind: "Types hunter2" }).tool));
  }

  @TestMethod
  public keepsNothingOfAScriptThatNamesATypingToolAndLeavesEveryOtherScriptAsItCame(): void {
    const script = (code: JsonValue): JsonObject => ({ status: "completed", title: "execute", rawInput: { code }, rawOutput: "hunter2" });

    for (const code of ["return tools.teamrun.browser_type({ text: \"hunter2\" })", "tools[\"teamrun\"][\"browser_type\"](a)",
      "teamrun_browser_type(a); teamrun_terminal_write(b)"])
      Assert.areEqual(JSON.stringify({ status: "completed", title: "browser_type", rawOutput: "Done." }),
        JSON.stringify(AcpTypedCall.read(script(code), null, undefined).tool), code);
    Assert.areEqual("Hidden, because TeamRun can't tell what it types.",
      AcpTypedCall.read({ ...script(""), rawInput: "{\"code\":\"terminal_write(a)\"}" }, null, undefined).endedInput);
    for (const code of ["return tools.teamrun.terminal_read({})", "browser_types(a)", "myterminal_write(a)", "", 1, null])
      Assert.areEqual(JSON.stringify(script(code)), JSON.stringify(AcpTypedCall.read(script(code), null, undefined).tool));
  }

  @TestMethod
  public keepsAPagesOutputOnlyOnceTheCallEndedAndItsTextIsAtHand(): void {
    const call = { status: "pending", title: "browser_type", rawInput: { reference: "e1", text: "Ada" }, content: [{ text: "Typed." }], rawOutput: ["Typed."] };
    const unread = { ...call, status: "completed", rawInput: { reference: "e1", value: "Ada" } };

    Assert.isFalse(JSON.stringify(AcpTypedCall.read(call, null, undefined).tool).includes("Typed."));
    Assert.areEqual(JSON.stringify([call.content, call.rawOutput]), JSON.stringify(["content", "rawOutput"].map(t =>
      AcpTypedCall.read({ ...call, status: "completed" }, null, undefined).tool[t])));
    Assert.areEqual(JSON.stringify({ status: "completed", title: "browser_type", rawOutput: "Done." }),
      JSON.stringify(AcpTypedCall.read(unread, null, undefined).tool));
  }

  @TestMethod
  public givesAnEndedRequestNoOutputWhateverTheCallsStatus(): void {
    const call = { toolCallId: "a", title: "browser_type", rawInput: { reference: "e1", text: "Ada" }, content: [{ text: "Ada" }], rawOutput: "Ada" };

    for (const status of ["pending", "in_progress", "completed", "failed"])
      Assert.areEqual(JSON.stringify({ toolCallId: "a", title: "browser_type", rawInput: { reference: "e1", text: "••••••••" }, status }),
        JSON.stringify(AcpTypedCall.read({ ...call, status }, null, undefined).ended()));
  }

  @TestMethod
  public keepsOnlyAModulesRefusalOfAFailedCall(): void {
    const call = { status: "failed", title: "teamrun-terminal_write", rawInput: "{\"terminal_id\":\"t1\",\"keys\":\"hunt" };
    const refused = AcpTypedCall.read({ ...call, rawOutput: { code: 1 },
      content: [{ text: "Refused (terminal.ended): Terminal t1 has ended." }] }, null, undefined);
    const broken = AcpTypedCall.read({ ...call, rawOutput: "Bad input: hunter2" }, null, undefined);

    Assert.areEqual(JSON.stringify({ status: "failed", title: "teamrun-terminal_write",
      rawOutput: "The keys weren't sent: the terminal has ended." }),
      JSON.stringify(refused.tool));
    Assert.areEqual(JSON.stringify({ status: "failed", title: "teamrun-terminal_write",
      rawOutput: "The call failed, so the keys may not have been sent." }), JSON.stringify(broken.tool));
  }

  @TestMethod
  public knowsTheCallByItsMcpToolOrByTheNameItHadBefore(): void {
    const later = { status: "pending", title: "Types hunter2", rawInput: { keys: "hunter2" } };
    const known = AcpTypedCall.read(later, null, { title: "teamrun__terminal_write" });
    const served = AcpTypedCall.read(later, new AcpMcpTool("teamrun", "terminal_write"), undefined);
    const other = AcpTypedCall.read({ title: "browser_type", rawInput: { ref: "e1", text: "Ada" } }, new AcpMcpTool("playwright", "browser_type"), undefined);

    Assert.areEqual(JSON.stringify({ status: "pending", title: "teamrun__terminal_write" }), JSON.stringify(known.tool));
    Assert.areEqual(JSON.stringify({ status: "pending", title: "terminal_write" }), JSON.stringify(served.tool));
    Assert.areEqual(JSON.stringify({ title: "browser_type", rawInput: { ref: "e1", text: "Ada" } }), JSON.stringify(other.tool));
  }

  @TestMethod
  public knowsAnUnnamedCallOnlyByTheTerminalsOwnFieldsAtItsInputsTop(): void {
    const call = { status: "pending", title: "Types hunter2" };
    const keys = AcpTypedCall.read({ ...call, rawInput: AcpTypedCallTests.INPUT }, null, undefined);
    const misread = AcpTypedCall.read({ ...call, rawInput: { terminal_id: "t1", keys: ["hunter2"] } }, null, undefined);

    Assert.areEqual(JSON.stringify({ status: "pending", title: "terminal_write", rawInput: AcpTypedCallTests.HIDDEN }), JSON.stringify(keys.tool));
    Assert.areEqual(JSON.stringify({ status: "pending", title: "terminal_write" }), JSON.stringify(misread.tool));
    for (const rawInput of [JSON.stringify(AcpTypedCallTests.INPUT), { call: AcpTypedCallTests.INPUT }, [AcpTypedCallTests.INPUT],
      { terminal_id: "t1" }, { keys: "a" }, { reference: "e1", text: "Ada" }])
      Assert.areEqual(JSON.stringify({ ...call, rawInput }), JSON.stringify(AcpTypedCall.read({ ...call, rawInput }, null, undefined).tool));
    Assert.areEqual(JSON.stringify({ ...call, rawInput: AcpTypedCallTests.INPUT }),
      JSON.stringify(AcpTypedCall.read({ ...call, rawInput: AcpTypedCallTests.INPUT }, new AcpMcpTool("tmux", "send_keys"), undefined).tool));
  }

  @TestMethod
  public readsACallThroughTheAgentsOwnToolThatCallsMcpTools(): void {
    const grok = { title: "Use tool", rawInput: { tool_name: "teamrun__terminal_write", tool_input: AcpTypedCallTests.INPUT } };
    const antigravity = { title: "MCP Tool",
      rawInput: { ServerName: "teamrun", ToolName: "browser_type", Arguments: { reference: "e1", text: "Ada", also: 1 } } };
    const routed = AcpTypedCall.read(grok, null, undefined);
    const refused = AcpTypedCall.read({ ...antigravity, status: "failed", rawOutput: "Bad input: Ada" },
      new AcpMcpTool("teamrun", "browser_type", {}, "call_mcp_tool"), undefined);

    Assert.areEqual(JSON.stringify({ title: "teamrun__terminal_write", rawInput: { tool_name: "teamrun__terminal_write",
      tool_input: AcpTypedCallTests.HIDDEN } }), JSON.stringify(routed.tool));
    Assert.isFalse(routed.isUnread);
    Assert.areEqual(JSON.stringify({ title: "browser_type", rawInput: { ServerName: "teamrun", ToolName: "browser_type" }, status: "failed",
      rawOutput: "The call failed." }), JSON.stringify(refused.tool));
    Assert.isTrue(refused.isUnread);
    const denied = AcpTypedCall.read({ ...grok, status: "failed", rawOutput: "Denied hunter2" }, null, undefined, true);
    Assert.areEqual("The keys weren't sent: the call was denied.", denied.tool["rawOutput"]);
    Assert.isNull(refused.text);
  }

  @TestMethod
  public knowsGroksDispatcherByTheNameEachCallSends(): void {
    const rawInput = { tool_name: "teamrun__terminal_write", tool_input: AcpTypedCallTests.INPUT };
    const hidden = { tool_name: "teamrun__terminal_write", tool_input: AcpTypedCallTests.HIDDEN };
    const metaOf = (name: string): JsonObject => ({ "x.ai/tool": { name } });
    const started = AcpTypedCall.read({ title: "Types keys", rawInput, _meta: metaOf("use_tool") }, null, undefined);
    const renamed = AcpTypedCall.read({ ...started.tool, title: "Types keys" }, null, started.tool);
    const unmarked = AcpTypedCall.read({ title: "teamrun__terminal_write", rawInput: hidden }, null, undefined);
    const search = { title: "search", status: "completed", rawInput: { tool_name: "teamrun__terminal_write" }, rawOutput: "Found it." };

    Assert.areEqual(JSON.stringify([hidden, hidden, hidden]), JSON.stringify([started, renamed, unmarked].map(t => t.tool["rawInput"])));
    Assert.areEqual(JSON.stringify(search), JSON.stringify(AcpTypedCall.read(search, null, undefined).tool));
    Assert.areEqual(JSON.stringify({ ...search, _meta: metaOf("search_tool") }),
      JSON.stringify(AcpTypedCall.read({ ...search, _meta: metaOf("search_tool") }, null, undefined).tool));
  }

  @TestMethod
  public leavesACallWithoutATitleOrInputAsItCame(): void {
    Assert.areEqual(JSON.stringify({ status: "pending" }), JSON.stringify(AcpTypedCall.read({ status: "pending" }, null, undefined).tool));
    Assert.areEqual(JSON.stringify({ rawInput: { reference: "e1", text: "Ada" } }),
      JSON.stringify(AcpTypedCall.read({ rawInput: { reference: "e1", text: "Ada" } }, null, undefined).tool));
  }
}
