/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { RecordedSends } from "../../fixtures/recorded-sends.fixture";
import { RecordedToolSteps } from "../../fixtures/recorded-tool-steps.fixture";
import { SendStepCase } from "../../fixtures/send-step-case.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";
import { ToolStepTitles } from "../../fixtures/tool-step-titles.fixture";

describe("the titles of steps that call TeamRun's own tools", () => {
  const titles = new ToolStepTitles();

  it.each(RecordedToolSteps.tools)("says in words what a step that calls %s does, did or couldn't do", tool => {
    const states = titles.statesOf(SendSteps.call(0, tool, {}));

    expect(new Set(states.slice(0, 3)).size, states.join(" | ")).toBe(3);
    for (const title of states) {
      expect(title).toMatch(/^[A-Z]/u);
      expect(title).not.toContain(tool);
      expect(title).not.toMatch(/^Us(?:ed|ing)\b/u);
    }
  });

  it("uses the same title in the list and on the one line, while the tool runs, after it and when it failed or was refused", () => {
    expect(titles.statesOf(SendSteps.call(0, "teamrun_list_chats", {})))
      .toEqual(["Listing the chats", "Listed the chats", "Couldn't list the chats", "Couldn't list the chats"]);
  });

  it("titles a tool the same however a provider names it, keeping another server's tool as it was", () => {
    expect([
      titles.named({ tool: "mcp__teamrun__git_status", status: "completed" }),
      titles.named({ tool: "git_status", server: "teamrun", status: "completed" }),
      titles.named({ tool: "other", servedTool: "git_status", status: "completed" }),
      titles.named({ tool: "git_status", server: "other", status: "completed" }),
      titles.named({ tool: "mcp__teamrun__git_status", server: "other", status: "completed" }),
      titles.named({ tool: "mcp__other__git_status", status: "completed" }),
      titles.named({ server: "teamrun", status: "completed" })
    ]).toEqual(["Checked the Git status", "Checked the Git status", "Checked the Git status", "Used it", "Used it", "Used it", "Call"]);
  });

  it("says a declined call couldn't be done and keeps the running words for one a stop cut off", () => {
    const declined = ToolStepTitles.note(0, "Call", { tool: "git_push", server: "teamrun", status: "declined" });

    expect(titles.shown([declined], MessageStatus.Completed)[0]).toBe("Couldn't push commits");
    expect(titles.shown([SendSteps.call(0, "git_push", {})], MessageStatus.Cancelled)[0]).toBe("Pushing commits");
  });

  it.each([
    new SendStepCase("@Bob, please check this.", " to Bob"),
    new SendStepCase("@Bob and @Ana, please check this.", " to Bob and Ana"),
    new SendStepCase("@Bob, @Ana and @Max, please check this.", " to Bob, Ana and Max"),
    new SendStepCase("@Bob, @Ana, @Max and @Eva, please check this.", " to Bob, Ana, Max and 1 other"),
    new SendStepCase("@Bob, @Ana, @Max, @Eva and @Dan, please check this.", " to Bob, Ana, Max and 2 others"),
    new SendStepCase("@Code Reviewer, please check this.", " to Code Reviewer"),
    new SendStepCase("@Bob, compare it with what @Ana wrote.", " to Bob"),
    new SendStepCase("@Code, look at this.", ""),
    new SendStepCase("@Nobody, look at this.", ""),
    new SendStepCase("@Own wrote this.", ""),
    new SendStepCase("I asked @Bob about it.", "")
  ])("names whom \"$text\" addresses while it's sent, and no one once it ended without saying whom", ({ text, words }) => {
    const call = SendSteps.call(0, "teamrun_send_message", { chat_id: "c1", text });

    expect(new Set(titles.shown([call], MessageStatus.Running))).toEqual(new Set([`Sending a message${words}`]));
    expect([ToolStepTitles.failure, ToolStepTitles.denial].flatMap(t => titles.shown([call, t], MessageStatus.Completed))
      .every(t => t === "Couldn't send a message")).toBe(true);
    expect(titles.shown([call], MessageStatus.Cancelled)[0]).toBe("Sending a message");
  });

  it.each(["pending", "in_progress", "failed"])("names no one in a send denied while its reply goes on, its step still %s, whoever is in the team", status => {
    const input = { chat_id: "c1", text: "@Bob, please check this." };
    const denied = ToolStepTitles.note(0, "Call", { toolCallId: "t1", tool: "mcp__teamrun__teamrun_send_message", input, servedTool: "teamrun_send_message",
      servedInput: input, status, denied: true });

    expect(new Set(titles.shown([denied], MessageStatus.Running))).toEqual(new Set(["Couldn't send a message"]));
  });

  it("titles a call that keeps no trace of its end by the reply it's in", () => {
    const untracked = ToolStepTitles.note(0, "Call", { servedTool: "git_status" });

    expect([MessageStatus.Running, MessageStatus.Completed].map(t => titles.shown([untracked], t)[0]))
      .toEqual(["Checking the Git status", "Checked the Git status"]);
  });

  it("names the teammate given to the report tool while it runs, and no one when it isn't known", () => {
    const report = SendSteps.call(0, "teamrun_message_report", { teammate_id: "reviewer", text: "Check it." });
    const unknown = SendSteps.call(0, "teamrun_message_report", { teammate_id: "gone", text: "Check it." });

    expect(titles.statesOf(report)).toEqual(["Sending a message to Code Reviewer", "Sent a message", "Couldn't send a message",
      "Couldn't send a message"]);
    expect(titles.shown([unknown], MessageStatus.Running)[0]).toBe("Sending a message");
  });

  it("names a sent message's teammates as its result recorded them, whoever was renamed or deleted since", () => {
    const text = "@Bob and @Ana, please check this.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob", "Ana"], ["Bob", "Ana"]).toJson());

    expect(titles.sent(text, result, ToolStepTitles.team)).toBe("Sent a message to Bob and Ana");
    expect(titles.sent(text, result, [ToolStepTitles.teammate("bob", "Robert")])).toBe("Sent a message to Bob and Ana");
  });

  it("names no one when the result names no one, though the text addresses a teammate of today", () => {
    const result = JSON.stringify(SendSteps.result("c1", [], [null]).toJson());

    expect(titles.sent("@Bob, please check this.", result, ToolStepTitles.team)).toBe("Sent a message");
    expect(titles.sent("@Code, look at this.", result, [ToolStepTitles.teammate("reviewer", "Code Reviewer")])).toBe("Sent a message");
  });

  it.each(RecordedToolSteps.tools)("titles the step each provider stores of %s the same, and keeps another server's title of it", tool => {
    const own = RecordedToolSteps.providers.map(t => titles.shown(RecordedToolSteps.own(t, tool), MessageStatus.Completed));
    const foreign = RecordedToolSteps.providers.map(t => titles.shown(RecordedToolSteps.foreign(t, tool), MessageStatus.Completed)[0]);

    expect(new Set(own.flat()).size, own.join(" | ")).toBe(1);
    expect(own[0]?.[0]).not.toContain(tool);
    expect(foreign).toEqual([`Used mcp__other__${tool}`, `Used ${tool}`]);
  });

  it.each(RecordedSends.providers)("names the teammates in the step %s stores of a long message it sent", provider => {
    expect(titles.shown([RecordedSends.of(provider)], MessageStatus.Completed)[0]).toBe("Sent a message to Bob and Carol");
  });

  it("keeps the terminal's own title of a step that names the tool it served", () => {
    const step = ToolStepTitles.note(0, "$ npm test", { tool: "terminal_run", title: "Run in Tools", status: "completed", servedTool: "terminal_run" });

    expect(titles.shown([step], MessageStatus.Completed)[0]).toBe("Run in Tools");
  });

  it.each(RecordedToolSteps.providers)("keeps the terminal's name in the steps %s stores of a command and of keys sent to it", provider => {
    expect(["terminal_run", "terminal_write"].map(t => titles.shown(RecordedToolSteps.own(provider, t), MessageStatus.Completed)[0]))
      .toEqual(["Run in Tools", "Sent keys to Tools"]);
  });
});
