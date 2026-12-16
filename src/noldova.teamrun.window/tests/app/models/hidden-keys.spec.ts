/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Approval, ApprovalKind, ApprovalStatus, DetailKind, type Message, MessageDetail, PermissionDetail, PermissionDetailKind, PermissionPayload,
  PermissionRisk, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { HiddenKeys } from "../../../src/app/models/hidden-keys";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("HiddenKeys", () => {
  const at = SampleData.timestamp;
  const typed = { terminal_id: "t1", keys: ProtocolResources.maskedText };
  const asked = (payload: JsonValue, status: ApprovalStatus = ApprovalStatus.Cancelled, kind: ApprovalKind = ApprovalKind.Tool): Approval =>
    new Approval("a1", "m2", kind, "mcp__teamrun__terminal_write", "mcp__teamrun__terminal_write", payload, SampleData.approval.options,
      status, null, at, status === ApprovalStatus.Pending ? null : at);
  const own = (module: string, details: readonly PermissionDetail[], status: ApprovalStatus = ApprovalStatus.Cancelled): Approval =>
    asked(new PermissionPayload(module, null, PermissionRisk.High, details).toJson(), status, ApprovalKind.Permission);
  const hidden = new PermissionDetail("Keys", PermissionDetailKind.Secret, null);
  const nameOf = (terminalId: string): string | null => terminalId === "t1" ? "Tools\nand\u202E more" : null;
  const step = (id: string, sequence: number, payloads: readonly JsonValue[]): Message => SampleData.wake(id, "c1", sequence, "")
    .withDetails(payloads.map((t, index) => new MessageDetail(index, DetailKind.Command, "ls", t, at)));

  it("names the terminal of a provider's ended request, in the shape each provider keeps it, also as JSON text", () => {
    const tool = "mcp__teamrun__terminal_write";
    const text = JSON.stringify(typed);
    const routed = { server: "teamrun", tool: "terminal_write", args: text };
    const payloads: readonly JsonValue[] = [{ tool, input: typed }, { server: "teamrun", tool: "terminal_write", arguments: typed },
      { toolCall: { title: "teamrun_terminal_write", rawInput: typed } }, { tool, input: text }, { tool: "mcp", input: routed },
      { tool: "mcp", input: JSON.stringify(routed) }, { tool: "mcp", input: JSON.stringify(JSON.stringify(routed)) },
      { toolCall: { title: "use_tool", rawInput: { tool_name: "teamrun__terminal_write", tool_input: typed } } },
      { toolCall: { title: "call_mcp_tool", rawInput: { ServerName: "teamrun", ToolName: "terminal_write", Arguments: typed } } },
      { tool, input: { ...typed, terminal_id: "t2" } }];

    expect(payloads.map(t => HiddenKeys.wordsOf(asked(t), nameOf))).toEqual([
      ...Array.from({ length: 9 }, () => "Keys hidden · Send keys to Tools\\u{000A}and\\u{202E} more"), "Keys hidden · Send keys to a terminal"]);
  });

  it("says nothing of a request that waits, that still shows its keys or that can't be read", () => {
    const tool = "mcp__teamrun__terminal_write";
    const shown = { ...typed, keys: "ls\r" };
    const payloads: readonly JsonValue[] = [{ tool, input: shown }, { tool, input: { keys: ProtocolResources.maskedText } }, { tool, input: "Hidden" },
      { tool: "mcp", input: { tool: "terminal_write" } }, { tool: "mcp", input: { tool: "terminal_write", args: "{\"terminal_id\":" } }, [typed], null];

    expect([asked({ tool, input: typed }, ApprovalStatus.Pending), ...payloads.map(t => asked(t))].map(t => HiddenKeys.wordsOf(t, nameOf)))
      .toEqual(Array.from({ length: 8 }, () => null));
  });

  it("says nothing of hidden keys that another tool's input holds, or that lie anywhere but in the call's own input", () => {
    const tool = "mcp__teamrun__terminal_write";
    const shown = { ...typed, keys: "ls\r" };
    const payloads: readonly JsonValue[] = [{ tool, input: { ...shown, previous: typed } }, { tool, input: shown, previous: typed },
      { tool: "mcp", input: { tool: "terminal_write", args: { ...shown, previous: typed }, previous: typed } },
      { tool: "notes_save", input: { ...shown, tool: "terminal_write", args: typed } },
      { toolCall: { title: "Save a note", rawInput: { ...shown, tool_name: "teamrun__terminal_write", tool_input: typed } } },
      { tool: "use_tool", input: { tool: "terminal_write", args: typed } }, { tool: "mcp", input: typed },
      { tool: "mcp", input: { tool: "notes_save", args: typed } }, { tool: "notes_save", input: typed }, { tool: "terminal_write_log", input: typed },
      { toolCall: { title: "Save a note", rawInput: typed } }, { input: typed }];

    expect(payloads.map(t => HiddenKeys.wordsOf(asked(t), nameOf))).toEqual(payloads.map(() => null));
  });

  it("names the terminal of Terminal's own ended request from its details", () => {
    const name = (value: string | null): PermissionDetail =>
      new PermissionDetail("Terminal", Object.isNull(value) ? PermissionDetailKind.Secret : PermissionDetailKind.Text, value);
    const requests = [own("terminal", [name("Build"), hidden]), own("terminal", [name(" "), hidden]), own("terminal", [name(null), hidden]),
      own("terminal", [hidden]), own("terminal", [name("Build"), hidden], ApprovalStatus.Pending), own("terminal", [name("Build")]), own("browser", [hidden]),
      own("terminal", [name("Build"), new PermissionDetail("Keys", PermissionDetailKind.Code, "ls\r")])];

    expect(requests.map(t => HiddenKeys.wordsOf(t, nameOf))).toEqual(["Keys hidden · Send keys to Build", "Keys hidden · Send keys to a terminal",
      "Keys hidden · Send keys to a terminal", "Keys hidden · Send keys to a terminal", null, null, null, null]);
  });

  it("takes each terminal's latest name from the steps it is given", () => {
    const named = (terminalTitle: JsonValue, terminalId: string = "t1"): JsonValue => ({ terminalId, terminalTitle });
    const messages = [step("b", 2, [named("Later"), named("Latest"), named("Other", "t2"), named(" "), named(null), null, ["t1"]]),
      step("a", 1, [named("First")])];

    const names = HiddenKeys.namesIn(messages);
    const later = HiddenKeys.namesIn([step("c", 3, [named("Newest")])], names);

    expect([names, later].map(t => [...t].map(([id, { title }]) => `${id} ${title}`))).toEqual([["t1 Latest", "t2 Other"], ["t1 Newest", "t2 Other"]]);
  });
});
