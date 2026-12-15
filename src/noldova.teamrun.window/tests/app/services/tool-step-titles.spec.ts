/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Harness, MessageDetail, MessageStatus, Resources as ProtocolResources, Teammate } from "@noldova/teamrun.protocol";
import type { JsonObject } from "@noldova/context.json";

import manifest from "../../../../noldova.teamrun/module.json";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";
import { StepRoster } from "../../../src/app/models/step-roster";
import { FormatterService } from "../../../src/app/services/formatter.service";

describe("the titles of steps that call TeamRun's own tools", () => {
  const formatter = new FormatterService();
  const tools = [...manifest.contributes.tools, ...ProtocolResources.terminalTools, ...ProtocolResources.computerUseTools, ...ProtocolResources.browserTools,
    ...ProtocolResources.gitTools];
  const teammate = (id: string, name: string): Teammate => new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t");
  const team = [teammate("bob", "Bob"), teammate("ana", "Ana"), teammate("max", "Max"), teammate("eva", "Eva"), teammate("dan", "Dan"),
    teammate("reviewer", "Code Reviewer"), teammate("writer", "Code Writer"), teammate("own", "Own")];
  const note = (sequence: number, text: string, payload: JsonObject): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Note, text, payload, SampleData.timestamp);
  const shown = (details: readonly MessageDetail[], status: MessageStatus, teammates: readonly Teammate[] = team): readonly (string | undefined)[] => {
    const reply = SampleData.withStatus(SampleData.reply, status, details);
    const entries = formatter.activity(reply);
    const roster = new StepRoster(teammates, "own");
    const listed = formatter.callsOf(reply, entries, null, false, false, null, undefined, [], null, roster).at(0)?.title;
    const step = formatter.latestStepOf(reply, entries, null, false, roster);
    return Object.isNull(step) ? [listed] : [listed, step.title, step.fullTitle];
  };
  const failure = note(1, "It failed.", { toolUseId: "tu-0", isError: true });
  const denial = note(1, "Denied by the TeamRun user.", { toolUseId: "tu-0", isError: true, denied: true });
  const statesOf = (call: MessageDetail, result: string = "[]"): readonly (string | undefined)[] => [
    ...new Set(shown([call], MessageStatus.Running)),
    ...new Set(shown([call, SendSteps.answer(1, 0, result)], MessageStatus.Completed)),
    ...new Set(shown([call, failure], MessageStatus.Completed)),
    ...new Set(shown([call, denial], MessageStatus.Completed))
  ];

  it.each(tools)("says in words what a step that calls %s does, did or couldn't do", tool => {
    const titles = statesOf(SendSteps.call(0, tool, {}));

    expect(new Set(titles.slice(0, 3)).size, titles.join(" | ")).toBe(3);
    for (const title of titles) {
      expect(title).toMatch(/^[A-Z]/u);
      expect(title).not.toContain(tool);
      expect(title).not.toMatch(/^Us(?:ed|ing)\b/u);
    }
  });

  it("uses the same title in the list and on the one line, while the tool runs, after it and when it failed or was refused", () => {
    expect(statesOf(SendSteps.call(0, "teamrun_list_chats", {})))
      .toEqual(["Listing the chats", "Listed the chats", "Couldn't list the chats", "Couldn't list the chats"]);
  });

  it("titles a tool the same however a provider names it, keeping another server's tool as it was", () => {
    const named = (payload: JsonObject): string | undefined => shown([note(0, "Call", { title: "Used it", ...payload })], MessageStatus.Completed)[0];

    expect([
      named({ tool: "mcp__teamrun__git_status", status: "completed" }),
      named({ tool: "git_status", server: "teamrun", status: "completed" }),
      named({ tool: "other", servedTool: "git_status", status: "completed" }),
      named({ tool: "git_status", server: "other", status: "completed" }),
      named({ tool: "mcp__other__git_status", status: "completed" }),
      named({ server: "teamrun", status: "completed" })
    ]).toEqual(["Checked the Git status", "Checked the Git status", "Checked the Git status", "Used it", "Used it", "Call"]);
  });

  it("says a declined call couldn't be done and keeps the running words for one a stop cut off", () => {
    expect(shown([note(0, "Call", { tool: "git_push", server: "teamrun", status: "declined" })], MessageStatus.Completed)[0]).toBe("Couldn't push commits");
    expect(shown([SendSteps.call(0, "git_push", {})], MessageStatus.Cancelled)[0]).toBe("Pushing commits");
  });

  it.each([
    { text: "@Bob, please check this.", words: " to Bob" },
    { text: "@Bob and @Ana, please check this.", words: " to Bob and Ana" },
    { text: "@Bob, @Ana and @Max, please check this.", words: " to Bob, Ana and Max" },
    { text: "@Bob, @Ana, @Max and @Eva, please check this.", words: " to Bob, Ana, Max and 1 other" },
    { text: "@Bob, @Ana, @Max, @Eva and @Dan, please check this.", words: " to Bob, Ana, Max and 2 others" },
    { text: "@Code Reviewer, please check this.", words: " to Code Reviewer" },
    { text: "@Bob, compare it with what @Ana wrote.", words: " to Bob" },
    { text: "@Code, look at this.", words: "" },
    { text: "@Nobody, look at this.", words: "" },
    { text: "@Own wrote this.", words: "" },
    { text: "I asked @Bob about it.", words: "" }
  ])("names whom \"$text\" addresses while it's sent and when it couldn't be", ({ text, words }) => {
    const call = SendSteps.call(0, "teamrun_send_message", { chat_id: "c1", text });

    expect(new Set(shown([call], MessageStatus.Running))).toEqual(new Set([`Sending a message${words}`]));
    expect([failure, denial].flatMap(t => shown([call, t], MessageStatus.Completed)).every(t => t === `Couldn't send a message${words}`)).toBe(true);
  });

  it("titles a call that keeps no trace of its end by the reply it's in", () => {
    const untracked = note(0, "Call", { servedTool: "git_status" });

    expect([MessageStatus.Running, MessageStatus.Completed].map(t => shown([untracked], t)[0])).toEqual(["Checking the Git status", "Checked the Git status"]);
  });

  it("names the teammate given to the report tool, and no one when it isn't known", () => {
    const report = (id: string): MessageDetail => SendSteps.call(0, "teamrun_message_report", { teammate_id: id, text: "Check it." });

    expect(statesOf(report("reviewer"))).toEqual(["Sending a message to Code Reviewer", "Sent a message to Code Reviewer",
      "Couldn't send a message to Code Reviewer", "Couldn't send a message to Code Reviewer"]);
    expect(shown([report("gone")], MessageStatus.Running)[0]).toBe("Sending a message");
  });

  it("names a sent message's teammates from its result, by their present names, and one since deleted by the name it had", () => {
    const call = SendSteps.call(0, "teamrun_send_message", { chat_id: "c1", text: "@Bob and @Ana, please check this." });
    const result = JSON.stringify(SendSteps.result("c1", ["Bob", "Ana"], ["Bob", "Ana"]).toJson());
    const listed = (teammates: readonly Teammate[]): string | undefined =>
      shown([call, SendSteps.answer(1, 0, result), SampleData.detail(2, DetailKind.Error, "It stopped.")], MessageStatus.Completed, teammates)[0];

    expect(listed(team)).toBe("Sent a message to Bob and Ana");
    expect(listed([teammate("bob", "Robert")])).toBe("Sent a message to Robert and Ana");
  });
});
