/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import manifest from "../../../../noldova.teamrun/module.json";
import { SendStepCase } from "../../fixtures/send-step-case.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";
import { ToolStepTitles } from "../../fixtures/tool-step-titles.fixture";

describe("the titles of steps that call TeamRun's own tools", () => {
  const titles = new ToolStepTitles();
  const tools = [...manifest.contributes.tools, ...ProtocolResources.terminalTools, ...ProtocolResources.computerUseTools, ...ProtocolResources.browserTools,
    ...ProtocolResources.gitTools];

  it.each(tools)("says in words what a step that calls %s does, did or couldn't do", tool => {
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
  ])("names whom \"$text\" addresses while it's sent and when it couldn't be", ({ text, words }) => {
    const call = SendSteps.call(0, "teamrun_send_message", { chat_id: "c1", text });

    expect(new Set(titles.shown([call], MessageStatus.Running))).toEqual(new Set([`Sending a message${words}`]));
    expect([ToolStepTitles.failure, ToolStepTitles.denial].flatMap(t => titles.shown([call, t], MessageStatus.Completed))
      .every(t => t === `Couldn't send a message${words}`)).toBe(true);
  });

  it("titles a call that keeps no trace of its end by the reply it's in", () => {
    const untracked = ToolStepTitles.note(0, "Call", { servedTool: "git_status" });

    expect([MessageStatus.Running, MessageStatus.Completed].map(t => titles.shown([untracked], t)[0]))
      .toEqual(["Checking the Git status", "Checked the Git status"]);
  });

  it("names the teammate given to the report tool, and no one when it isn't known", () => {
    const report = SendSteps.call(0, "teamrun_message_report", { teammate_id: "reviewer", text: "Check it." });
    const unknown = SendSteps.call(0, "teamrun_message_report", { teammate_id: "gone", text: "Check it." });

    expect(titles.statesOf(report)).toEqual(["Sending a message to Code Reviewer", "Sent a message to Code Reviewer",
      "Couldn't send a message to Code Reviewer", "Couldn't send a message to Code Reviewer"]);
    expect(titles.shown([unknown], MessageStatus.Running)[0]).toBe("Sending a message");
  });

  it("names a sent message's teammates from its result, by their present names, and one since deleted by the name it had", () => {
    const text = "@Bob and @Ana, please check this.";
    const result = JSON.stringify(SendSteps.result("c1", ["Bob", "Ana"], ["Bob", "Ana"]).toJson());

    expect(titles.sent(text, result, ToolStepTitles.team)).toBe("Sent a message to Bob and Ana");
    expect(titles.sent(text, result, [ToolStepTitles.teammate("bob", "Robert")])).toBe("Sent a message to Robert and Ana");
  });

  it("names no one when the result names no one, though the text addresses a teammate of today", () => {
    const result = JSON.stringify(SendSteps.result("c1", [], [null]).toJson());

    expect(titles.sent("@Bob, please check this.", result, ToolStepTitles.team)).toBe("Sent a message");
    expect(titles.sent("@Code, look at this.", result, [ToolStepTitles.teammate("reviewer", "Code Reviewer")])).toBe("Sent a message");
  });

  it.each(["Claude Code", "Codex"])("keeps the terminal's name in the steps %s makes of a command and of keys sent to it", provider => {
    const payload = provider === "Codex" ? { server: "teamrun" } : { toolUseId: "tu-0" };
    const steps = [ToolStepTitles.terminal("terminal_run", "Run in Tools", payload), ToolStepTitles.terminal("terminal_write", "Sent keys to Tools", payload)];

    expect(steps.map(t => [...new Set(titles.shown([t], MessageStatus.Completed))])).toEqual([["Run in Tools"], ["Sent keys to Tools"]]);
  });
});
