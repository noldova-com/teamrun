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

  it("names the terminal of a provider's ended request, wherever the request holds the call's input", () => {
    const payloads: readonly JsonValue[] = [{ tool: "terminal_write", input: typed }, { server: "teamrun", arguments: typed },
      { toolCall: { rawInput: typed } },
      { tool: "mcp", input: { tool: "terminal_write", args: typed } }, { input: { ...typed, terminal_id: "t2" } }];

    expect(payloads.map(t => HiddenKeys.wordsOf(asked(t), nameOf))).toEqual([
      ...Array.from({ length: 4 }, () => "Keys hidden · Send keys to Tools\\u{000A}and\\u{202E} more"), "Keys hidden · Send keys to a terminal"]);
  });

  it("says nothing of a request that waits, that still shows its keys or that types into no terminal", () => {
    const payloads: readonly JsonValue[] = [{ input: { ...typed, keys: "ls\r" } }, { input: { keys: ProtocolResources.maskedText } },
      { input: "Hidden" }, [typed], null];

    expect([asked({ input: typed }, ApprovalStatus.Pending), ...payloads.map(t => asked(t))].map(t => HiddenKeys.wordsOf(t, nameOf)))
      .toEqual([null, null, null, null, null, null]);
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

  it("takes a terminal's latest name from the steps it is given", () => {
    const named = (terminalTitle: JsonValue, terminalId: string = "t1"): JsonValue => ({ terminalId, terminalTitle });
    const messages = [step("b", 2, [named("Later"), named("Latest"), named("Other", "t2"), named(" "), named(null), null, ["t1"]]),
      step("a", 1, [named("First")])];

    expect([HiddenKeys.nameIn(messages, "t1"), HiddenKeys.nameIn(messages, "t2"), HiddenKeys.nameIn(messages, "t3")]).toEqual(["Latest", "Other", null]);
  });
});
