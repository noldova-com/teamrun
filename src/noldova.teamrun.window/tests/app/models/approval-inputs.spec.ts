/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { Approval, ApprovalKind, ApprovalStatus } from "@noldova/teamrun.protocol";

import { ApprovalPermission } from "../../../src/app/models/approval-permission";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ApprovalInputs", () => {
  const linesOf = (nativeKind: string, summary: string, payload: JsonValue,
    kind: ApprovalKind = ApprovalKind.Tool): readonly string[] => (ApprovalPermission.toRequest(
    new Approval("ap1", "m2", kind, nativeKind, summary, payload, SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp,
      null), "Alice", null, "Provider").details ?? String.empty).split("\n");

  it("shows why Claude Code's command runs and each input beside it, and the command once", () => {
    expect(linesOf("Bash", "Bash: npm test", { tool: "Bash", askReason: "It writes files", input: { command: "npm test", description: "Run the tests", timeout: 60,
      run_in_background: false } })).toEqual(["Bash: npm test", "Why you're asked: It writes files", "Description: Run the tests", "timeout: 60",
      "run_in_background: false"]);
  });

  it("shows every line of a Claude Code edit, each set apart, so none reads as another input", () => {
    expect(linesOf("Edit", "Edit: /w/a.ts", { tool: "Edit", input: { file_path: "/w/a.ts", old_string: "a\n  b", new_string: "a\nFolder: /safe\n" } }))
      .toEqual(["Edit: /w/a.ts", "Old text:", "\u2502 a", "\u2502   b", "New text:", "\u2502 a", "\u2502 Folder: /safe", "\u2502 "]);
  });

  it("shows the text a TeamRun tool types through Claude Code, whose summary names only its inputs, with hidden characters by name", () => {
    expect(linesOf("mcp__teamrun__terminal_write", "mcp__teamrun__terminal_write (terminalId, text)", { tool: "mcp__teamrun__terminal_write",
      input: { terminalId: "t1", text: "rm\u202E -r\tnotes" } })).toEqual(["Send keys to a terminal", "Terminal: t1", "Text: rm\\u{202E} -r\\tnotes",
      "Kind: mcp__teamrun__terminal_write"]);
  });

  it("starts with what one of TeamRun's tools does, also without inputs, and keeps the name of a tool it has no words for or of another server", () => {
    const askOf = (tool: string): readonly string[] => linesOf(tool, tool, { tool, input: {} });

    expect(askOf("mcp__teamrun__teamrun_list_chats")).toEqual(["List the chats", "Kind: mcp__teamrun__teamrun_list_chats"]);
    expect(askOf("mcp__teamrun__unknown")).toEqual(["mcp__teamrun__unknown"]);
    expect(askOf("mcp__docs__teamrun_list_chats")).toEqual(["mcp__docs__teamrun_list_chats"]);
  });

  it("shows the text a TeamRun tool types through Codex under Codex's own question, and the server and tool the question doesn't name", () => {
    const message = "Allow the teamrun MCP server to run tool \"browser_type\"?";

    expect(linesOf("elicitation", `${message} (ref, text)`, { server: "teamrun", message, tool: "browser_type", arguments: { ref: "e1", text: "a  b" } }))
      .toEqual([message, "ref: e1", "Text: a  b"]);
    expect(linesOf("elicitation", "Allow it?", { server: "docs", message: "Allow it?", tool: "Search", arguments: null }))
      .toEqual(["Allow it?", "Server: docs", "Tool: Search"]);
    expect(linesOf("elicitation", "Allow…", { server: "docs", message: "Allow docs to search?", tool: null, arguments: {} }))
      .toEqual(["Allow…", "Message: Allow docs to search?", "Server: docs"]);
  });

  it("shows a Codex command's folder, its reason and every other field, and a file change's reason and folder", () => {
    expect(linesOf("commandExecution", "Run command: npm i", { command: "npm i", cwd: "/w/site", reason: "It needs the network",
      otherFields: { additionalPermissions: { network: true } } })).toEqual(["Run command: npm i", "Folder: /w/site", "Reason: It needs the network",
      "additionalPermissions: {\"network\":true}"]);
    expect(linesOf("fileChange", "Apply file changes: apply (grant root /w)", { reason: "apply", grantRoot: "/w" }))
      .toEqual(["Apply file changes: apply (grant root /w)", "Folder it can write in: /w", "Reason: apply"]);
    expect(linesOf("fileChange", "Apply file changes: apply", { reason: "apply", grantRoot: null })).toEqual(["Apply file changes: apply"]);
  });

  it("names each file of a Codex change with its diff, and one Codex gives no diff for by its path", () => {
    const changes = [{ path: "/w/a.ts", kind: "update", diff: "-a\n+b" }, { path: "/w/b.ts to /w/c.ts", kind: "move", diff: null },
      { path: "/w/d.ts", kind: "link", diff: "x" }, { path: 3 }, "e"];

    expect(linesOf("fileChange", "Apply file changes", { reason: null, grantRoot: null, changes })).toEqual(["Apply file changes", "Edit /w/a.ts:", "\u2502 -a",
      "\u2502 +b", "Move: /w/b.ts to /w/c.ts", "Change /w/d.ts:", "\u2502 x", "Change: {\"path\":3}", "Change: e"]);
    expect(linesOf("fileChange", "Apply file changes", { changes: "all" })).toEqual(["Apply file changes", "Change: all"]);
  });

  it("gives a Claude Code command's time limit in minutes and seconds, and any other value as the provider gave it", () => {
    const limits = [600_000, 60_000, 90_000, 1_000, 1_500, 0, "1000"]
      .map(t => linesOf("Bash", "Bash: ls", { tool: "Bash", input: { command: "ls", timeout: t } })[1]);

    expect(limits).toEqual(["Time limit: 10 minutes", "Time limit: 1 minute", "Time limit: 1 minute 30 seconds", "Time limit: 1 second", "timeout: 1500",
      "timeout: 0", "timeout: 1000"]);
    expect(linesOf("bash", "bash: ls", { tool: "bash", input: { command: "ls", timeout: 1_000 } })).toEqual(["Bash: ls", "timeout: 1000"]);
  });

  it("says network access in words only when Codex asks for nothing else", () => {
    const asked = [{ network: { enabled: true } }, { network: { enabled: true }, fileSystem: null },
      { network: { enabled: true }, fileSystem: { write: ["/"] } }, { network: { enabled: false } }, { network: { enabled: true, hosts: ["a"] } }, {}, "all"];

    expect(asked.map(t => linesOf("commandExecution", "Run command: ls", { command: "ls", otherFields: { additionalPermissions: t } })[1])).toEqual([
      "Further permissions: network access", "Further permissions: network access",
      "additionalPermissions: {\"network\":{\"enabled\":true},\"fileSystem\":{\"write\":[\"/\"]}}", "additionalPermissions: {\"network\":{\"enabled\":false}}",
      "additionalPermissions: {\"network\":{\"enabled\":true,\"hosts\":[\"a\"]}}", "additionalPermissions: {}", "additionalPermissions: all"]);
  });

  it("keeps the raw name of a known input whose value isn't text", () => {
    expect(linesOf("write", "write", { tool: "write", input: { content: ["a"], terminalId: 2 } }, ApprovalKind.FileChange))
      .toEqual(["Write", "content: [\"a\"]", "terminalId: 2"]);
  });

  it("indents a file's lines by their tabs, and names a tab anywhere else", () => {
    const input = { path: "a.ts", oldText: "\treturn a;", newText: "\tif (a)\r\n\t\treturn\ta;\n\t", content: "\ta\t" };

    expect(linesOf("edit", "edit: a.ts", { tool: "edit", input }, ApprovalKind.FileChange)).toEqual(["Edit: a.ts", "Old text:", "\u2502 \treturn a;",
      "New text:", "\u2502 \tif (a)", "\u2502 \t\treturn\\ta;", "\u2502 \\t", "Content: \"\\ta\\t\""]);
    expect(linesOf("save", "save", { tool: "save", input: { content: "\ta\n\tb" } })).toEqual(["Save", "Content:", "\u2502 \\ta", "\u2502 \\tb"]);
    expect(linesOf("type", "type", { tool: "type", input: { text: "\tls\n\tcd" } }, ApprovalKind.FileChange))
      .toEqual(["Type", "Text:", "\u2502 \\tls", "\u2502 \\tcd"]);
  });

  it("indents a diff's lines after their marks, and puts a file Codex adds on lines of its own", () => {
    const changes = [{ path: "/w/a.ts", kind: "update", diff: "@@ -1 +1 @@\n \tkept\n-\told\tone\n+\t\tnew\n+\t" },
      { path: "/w/b.ts", kind: "add", diff: "one" }, { path: "/w/c.ts", kind: "add", diff: "+\ta" }, { path: "/w/d.ts", kind: "add", diff: "" }];

    expect(linesOf("fileChange", "Apply file changes", { changes }, ApprovalKind.FileChange)).toEqual(["Apply file changes", "Edit /w/a.ts:",
      "\u2502 @@ -1 +1 @@", "\u2502  \tkept", "\u2502 -\told\\tone", "\u2502 +\t\tnew", "\u2502 +\\t", "Add /w/b.ts:", "\u2502 one",
      "Add /w/c.ts:", "\u2502 +\\ta",
      "Add /w/d.ts:", "\u2502 \"\""]);
  });

  it("names the provider's own kind only when the card doesn't already say it", () => {
    expect([linesOf("Bash", "Bash: ls", null), linesOf("execute", "ls", null), linesOf("read", "read", null), linesOf("read", "Read a.ts", null)])
      .toEqual([["Bash: ls"], ["ls"], ["Read"], ["Read a.ts", "Kind: read"]]);
  });

  it("starts a plain tool name with a capital letter, and keeps a name of several parts, a command and a tool the request doesn't name as they are", () => {
    expect([linesOf("edit", "edit: /w/a.ts", { tool: "edit", input: { path: "/w/a.ts" } }),
      linesOf("elicitation", "write (ref)", { tool: "write", arguments: { ref: "e1" } }),
      linesOf("list_files", "list_files", { tool: "list_files", input: {} }), linesOf("execute", "write: x", { command: "write: x" }),
      linesOf("read", "readme", { tool: "read" })]).toEqual([["Edit: /w/a.ts"], ["Write", "ref: e1"], ["list_files"], ["write: x"], ["readme", "Kind: read"]]);
  });

  it("keeps a description that is a tool's own input under its own name", () => {
    expect(linesOf("save", "save", { tool: "save", input: { description: "A trail" } })).toEqual(["Save", "description: A trail"]);
    expect(linesOf("Bash", "Bash: ls", { tool: "Bash", input: { command: "ls", description: 7 } })).toEqual(["Bash: ls", "description: 7"]);
  });

  it("shows each input of a Pi or model server tool, quoting what would look empty or lose its spaces", () => {
    expect(linesOf("write", "write: a.txt", { tool: "write", input: { path: "a.txt", content: " two  words ", mode: "", "": 1, "a\nb": null } }))
      .toEqual(["Write: a.txt", "Content: \" two  words \"", "mode: \"\"", "\"\": 1", "a\\nb: null"]);
    expect(linesOf("run", "run", { tool: "run", input: ["a", "b"] })).toEqual(["Run", "Input: [\"a\",\"b\"]"]);
  });

  it("shows two inputs that both read as the summary's value, as it can't say which the summary names", () => {
    expect(linesOf("copy", "copy: a", { tool: "copy", input: { from: "a", to: "a" } })).toEqual(["Copy: a", "from: a", "to: a"]);
  });

  it("shows an ACP agent's raw input, or what its call says when it has none", () => {
    const envelope = { sessionId: "s1", options: [{ optionId: "yes" }] };

    expect(linesOf("edit", "Edit a.ts", { ...envelope, toolCall: { toolCallId: "t1", title: "Edit a.ts", kind: "edit", rawInput: { path: "/w/a.ts", text: "b" },
      content: [{ type: "diff" }] } })).toEqual(["Edit a.ts", "path: /w/a.ts", "Text: b", "Kind: edit"]);
    expect(linesOf("edit", "Edit a…", { ...envelope, note: "n", toolCall: { toolCallId: "t1", title: "Edit a.ts", status: "pending",
      locations: [{ path: "/w/a.ts" }] } })).toEqual(["Edit a…", "note: n", "title: Edit a.ts", "locations: [{\"path\":\"/w/a.ts\"}]", "Kind: edit"]);
    expect(linesOf("edit", "Edit", { ...envelope, toolCall: { title: 7 } })).toEqual(["Edit", "title: 7", "Kind: edit"]);
  });

  it("doesn't repeat an ACP terminal's command, folder and variables the summary holds whole, and bars a command of several lines", () => {
    expect(linesOf("execute", "npm test in /w with CI=1", { command: "npm test", cwd: "/w", env: { CI: "1" } })).toEqual(["npm test in /w with CI=1"]);
    expect(linesOf("execute", "npm test in /w", { command: "npm\ntest", cwd: "/w" })).toEqual(["npm test in /w", "Folder: /w", "command:", "\u2502 npm", "\u2502 test"]);
    expect(linesOf("Bash", "Bash: a\nReason: safe", { tool: "Bash", input: { command: "a\nReason: safe" } })).toEqual(["\u2502 Bash: a", "\u2502 Reason: safe"]);
  });
});
