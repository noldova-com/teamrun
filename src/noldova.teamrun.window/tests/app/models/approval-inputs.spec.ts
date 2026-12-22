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

  it("tells a tab in a command from the code the command holds itself, for Claude Code and Codex, and keeps a command's backslashes", () => {
    const commands = ["cat a\\tb", "cat a\tb", "cat a\\u{0009}b", "cd C:\\repos\\temp"];
    const shown = ["cat a\\tb", "cat a\\u{0009}b", "cat a\\\\u{0009}b", "cd C:\\repos\\temp"];

    expect(commands.map(t => linesOf("Bash", `Bash: ${t}`, { tool: "Bash", input: { command: t } }))).toEqual(shown.map(t => [`Bash: ${t}`]));
    expect(commands.map(t => linesOf("commandExecution", t, { command: t }, ApprovalKind.Command)[0])).toEqual(shown);
  });

  it("tells a deletion from a replacement with two quote characters", () => {
    const asked = (text: string): readonly string[] => linesOf("Edit", "Edit: /w/a.ts",
      { tool: "Edit", input: { file_path: "/w/a.ts", old_string: "a", new_string: text } }, ApprovalKind.FileChange).slice(2);

    expect([asked(""), asked("\"\"")]).toEqual([["New text: \"\""], ["New text:", "\u2502 \"\""]]);
  });

  it("shows every line of a Claude Code edit, each set apart, so none reads as another input", () => {
    expect(linesOf("Edit", "Edit: /w/a.ts", { tool: "Edit", input: { file_path: "/w/a.ts", old_string: "a\n  b", new_string: "a\nFolder: /safe\n" } }))
      .toEqual(["Edit: /w/a.ts", "Old text:", "\u2502 a", "\u2502   b", "New text:", "\u2502 a", "\u2502 Folder: /safe", "\u2502 "]);
  });

  it("shows the text a TeamRun tool types through Claude Code, whose summary names only its inputs, with hidden characters by their codes", () => {
    const typed = (keys: string): readonly string[] => linesOf("mcp__teamrun__terminal_write", "mcp__teamrun__terminal_write (terminal_id, keys)",
      { tool: "mcp__teamrun__terminal_write", input: { terminal_id: "t1", keys } });

    expect(typed("rm\u202E -r\tnotes")).toEqual(["Send keys to a terminal", "Terminal: t1", "Text: rm\\u{202E} -r\\u{0009}notes",
      "Kind: mcp__teamrun__terminal_write"]);
    expect(typed("Send keys to a terminal")[2]).toBe("Text: Send keys to a terminal");
    expect(linesOf("mcp__teamrun__computer_key", "mcp__teamrun__computer_key (keys)", { tool: "mcp__teamrun__computer_key", input: { keys: "Tab" } })[1])
      .toBe("keys: Tab");
  });

  it("leaves out only the input the first line is made of, not another that reads the same", () => {
    expect(linesOf("Bash", "Bash: ls", { tool: "Bash", input: { command: "ls", description: "ls" } })).toEqual(["Bash: ls", "Description: ls"]);
    expect(linesOf("save", "save", { tool: "save", input: { name: "save" } })).toEqual(["Save", "name: save"]);
    expect(linesOf("ls", "ls", { tool: "ls", input: { command: "ls" } })).toEqual(["Ls", "command: ls"]);
    expect(linesOf("commandExecution", "Run command: ls", { command: "ls", cwd: "ls", reason: "ls" }))
      .toEqual(["Run command: ls", "Folder: ls", "Reason: ls"]);
    expect(linesOf("elicitation", "Allow it?", { server: "it", message: "Allow it?", tool: "Allow", arguments: {} }))
      .toEqual(["Allow it?", "Server: it", "Tool: Allow"]);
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
    expect(linesOf("write", "write", { tool: "write", input: { content: ["a"], terminal_id: 2, keys: 3 } }, ApprovalKind.FileChange))
      .toEqual(["Write", "content: [\"a\"]", "terminal_id: 2", "keys: 3"]);
  });

  it("indents a file's lines by their tabs, and shows a tab anywhere else by its code", () => {
    const input = { path: "a.ts", oldText: "\treturn a;", newText: "\tif (a)\r\n\t\treturn\ta;\n\t", content: "\ta\t" };

    expect(linesOf("edit", "edit: a.ts", { tool: "edit", input }, ApprovalKind.FileChange)).toEqual(["Edit: a.ts", "Old text:", "\u2502 \treturn a;",
      "New text:", "\u2502 \tif (a)", "\u2502 \t\treturn\ta;", "\u2502 \t", "Content: \"\ta\t\""]);
    expect(linesOf("save", "save", { tool: "save", input: { content: "\ta\n\tb" } })).toEqual(["Save", "Content:", "\u2502 \\u{0009}a", "\u2502 \\u{0009}b"]);
    expect(linesOf("type", "type", { tool: "type", input: { text: "\tls\n\tcd" } }, ApprovalKind.FileChange))
      .toEqual(["Type", "Text:", "\u2502 \\u{0009}ls", "\u2502 \\u{0009}cd"]);
  });

  it("indents a diff's lines after their marks, and puts a file Codex adds on lines of its own", () => {
    const changes = [{ path: "/w/a.ts", kind: "update", diff: "@@ -1 +1 @@\n \tkept\n-\told\tone\n+\t\tnew\n+\t" },
      { path: "/w/b.ts", kind: "add", diff: "one" }, { path: "/w/c.ts", kind: "add", diff: "+\ta" }, { path: "/w/d.ts", kind: "add", diff: "" }];

    expect(linesOf("fileChange", "Apply file changes", { changes }, ApprovalKind.FileChange)).toEqual(["Apply file changes", "Edit /w/a.ts:",
      "\u2502 @@ -1 +1 @@", "\u2502  \tkept", "\u2502 -\told\tone", "\u2502 +\t\tnew", "\u2502 +\t", "Add /w/b.ts:", "\u2502 one",
      "Add /w/c.ts:", "\u2502 +\ta",
      "Add /w/d.ts: \"\""]);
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
      .toEqual(["Write: a.txt", "Content: \" two  words \"", "mode: \"\"", "\"\": 1", "a\\u{000A}b: null"]);
    expect(linesOf("run", "run", { tool: "run", input: ["a", "b"] })).toEqual(["Run", "Input: [\"a\",\"b\"]"]);
  });

  it("shows two inputs that both read as the summary's value, as it can't say which the summary names", () => {
    expect(linesOf("copy", "copy: a", { tool: "copy", input: { from: "a", to: "a" } })).toEqual(["Copy: a", "from: a", "to: a"]);
  });

  it("shows an ACP agent's raw input, or what its call says when it has none", () => {
    const envelope = { sessionId: "s1", options: [{ optionId: "yes" }] };

    expect(linesOf("edit", "Edit a.ts", { ...envelope, toolCall: { toolCallId: "t1", title: "Edit a.ts", kind: "edit", rawInput: { path: "/w/a.ts", text: "b" },
      content: [], locations: [{ path: "/w/a.ts" }] } })).toEqual(["Edit a.ts", "path: /w/a.ts", "Text: b", "Kind: edit"]);
    expect(linesOf("edit", "Edit a…", { ...envelope, note: "n", toolCall: { toolCallId: "t1", title: "Edit a.ts", status: "pending",
      locations: [{ path: "/w/a.ts" }] } })).toEqual(["Edit a…", "note: n", "title: Edit a.ts", "locations: [{\"path\":\"/w/a.ts\"}]", "Kind: edit"]);
    expect(linesOf("edit", "Edit", { ...envelope, toolCall: { title: 7 } })).toEqual(["Edit", "title: 7", "Kind: edit"]);
  });

  it("shows an ACP agent's locations beside its raw input unless a path the input or a diff names is each of their files whole", () => {
    const placed = (locations: JsonValue, rawInput: JsonValue, content: JsonValue = []): boolean => linesOf("edit", "Edit", { toolCall: { title: "Edit", rawInput,
      content, locations } }).some(t => t.startsWith("locations: "));

    expect(linesOf("edit", "Edit", { toolCall: { title: "Edit", rawInput: { new_string: "b" }, locations: [{ path: "/w/a.ts" }] } }))
      .toEqual(["Edit", "locations: [{\"path\":\"/w/a.ts\"}]", "New text: b", "Kind: edit"]);
    expect([placed([{ path: "/w/a.ts" }], { edits: [{ file_path: "/w/a.ts" }] }), placed([{ path: "C:\\w\\a.ts", line: 2 }], { FilePath: "C:\\w\\a.ts" }),
      placed([{ path: "/w/a.ts" }], { text: "b" }, [{ type: "diff", path: "/w/a.ts", newText: "b" }]), placed([], { text: "b" })]).toEqual([false, false, false, false]);
    expect([placed([{ path: "/other/project/README.md" }], { new_string: "README.md" }), placed([{ path: "/other/project/README.md" }], { path: "/project/README.md" }),
      placed([{ path: "/other/project/README.md" }], { new_string: "/other/project/README.md" }), placed([{ path: "C:\\w\\a.ts" }], { path: "a.ts" }),
      placed([{ path: "/w/a.ts" }, { path: "/w/b.ts" }], { path: "/w/a.ts" }), placed([7], { path: "7" }), placed("/w/a.ts", { path: "/w/a.ts" }),
      placed([{ path: "/w/a.ts" }], { path: 1 })]).toEqual([true, true, true, true, true, true, true, true]);
  });

  it("leaves out an ACP agent's diff only when one edit of its raw input has its file, old and new text, each in its own place", () => {
    const asked = (rawInput: JsonValue, ...content: readonly JsonValue[]): readonly string[] => linesOf("edit", "Edit a.ts",
      { sessionId: "s1", options: [], toolCall: { toolCallId: "t1", title: "Edit a.ts", kind: "edit", rawInput, content: [...content] } });
    const diff = { type: "diff", path: "/w/a.ts", oldText: "one\n\ttwo", newText: "one\n\tthree" };
    const lines = ["Edit /w/a.ts:", "\u2502 -one", "\u2502 -\ttwo", "\u2502 +one", "\u2502 +\tthree"];

    const edit = { file_path: "/w/a.ts", old_string: diff.oldText, new_string: diff.newText };
    expect(asked({ edits: [edit] }, diff)).toEqual(["Edit a.ts", `edits: ${JSON.stringify([edit])}`, "Kind: edit"]);
    expect(asked({ path: "/w/a.ts", oldText: diff.oldText, newText: diff.newText }, diff)).not.toContain("Edit /w/a.ts:");
    expect([{ file: "/w/a.ts" }, { file: "/w/a.ts", newText: diff.newText }, { file: "/w/a.ts", oldText: diff.oldText }, { ...edit, file_path: "/w/b.ts" },
      { ...edit, old_string: diff.newText, new_string: diff.oldText }, { ...edit, content: "other" }, { ...edit, path: "/w/b.ts" },
      { file: "/w/a.ts", from: diff.oldText, to: diff.newText }, { path: "/w/a.ts", edits: [{ oldText: diff.oldText, newText: diff.newText }] }]
      .map(t => asked(t, diff).slice(1, 6))).toEqual([lines, lines, lines, lines, lines, lines, lines, lines, lines]);
    expect(asked({ edits: [{ path: "a.ts", oldText: "one", newText: "two" }, { path: "b.ts", oldText: "two", newText: "three" }] },
      { type: "diff", path: "a.ts", oldText: "two", newText: "three" }).slice(1, 4)).toEqual(["Edit a.ts:", "\u2502 -two", "\u2502 +three"]);
    expect(asked(null, diff)).toEqual(["Edit a.ts", ...lines, "Kind: edit"]);
  });

  it("shows an ACP agent's new file whole, a text it removes, and other content it sends beside its raw input", () => {
    const asked = (...content: readonly JsonValue[]): readonly string[] => linesOf("edit", "Edit a.ts",
      { toolCall: { title: "Edit a.ts", rawInput: { path: "/w/a.ts", content: "b" }, content: [...content] } }).slice(1, -3);

    expect(asked({ type: "diff", path: "/w/c.ts", oldText: null, newText: "\tb" })).toEqual(["Add /w/c.ts:", "\u2502 \tb"]);
    expect(asked({ type: "diff", path: "/w/a.ts", newText: "b" })).toEqual([]);
    expect(asked({ type: "diff", path: "/w/a.ts", oldText: "a", newText: "b" })).toEqual(["Edit /w/a.ts:", "\u2502 -a", "\u2502 +b"]);
    expect(asked({ type: "diff", path: "/w/a.ts", oldText: "b", newText: "" })).toEqual(["Edit /w/a.ts:", "\u2502 -b"]);
    expect(asked({ type: "content", content: { type: "text", text: "Why" } }, { type: "content", content: { type: "text", text: "b" } },
      { type: "content", content: { type: "text", text: "Edit a.ts" } })).toEqual(["content: Why", "content: b"]);
    expect(asked({ type: "terminal", terminalId: "t1" }, "x", { type: "diff" }, { type: "diff", path: "a" },
      { type: "diff", path: "a", oldText: 1, newText: "c" }))
      .toEqual(["content: {\"type\":\"terminal\",\"terminalId\":\"t1\"}", "content: x", "content: {\"type\":\"diff\"}",
        "content: {\"type\":\"diff\",\"path\":\"a\"}", "content: {\"type\":\"diff\",\"path\":\"a\",\"oldText\":1,\"newText\":\"c\"}"]);
    expect(linesOf("edit", "Edit a.ts", { toolCall: { title: "Edit a.ts", content: "x" } })).toEqual(["Edit a.ts", "content: x", "Kind: edit"]);
  });

  it("shows an Antigravity request's inputs once, and the copy beside them only when it says something else", () => {
    const input = { Content: "hello", Overwrite: true, Path: "/tmp/project/probe.txt" };
    const asked = (args: JsonValue): readonly string[] => linesOf("edit", "File ../../../private/tmp/project/probe.txt", { sessionId: "s1", options: [],
      toolCall: { sessionUpdate: "tool_call", toolCallId: "call_1048318647159021500", name: "write_file", args, status: "pending", kind: "edit",
        title: "File ../../../private/tmp/project/probe.txt", locations: [{ path: "/private/tmp/project/probe.txt" }], rawInput: input,
        content: [{ type: "diff", path: "/tmp/project/probe.txt", newText: "hello" }] } });
    const shown = ["Content: hello", "Overwrite: true", "Path: /tmp/project/probe.txt", "Kind: edit"];

    const located = "locations: [{\"path\":\"/private/tmp/project/probe.txt\"}]";
    expect(asked({ Path: "/tmp/project/probe.txt", Content: "hello", Overwrite: true }))
      .toEqual(["File ../../../private/tmp/project/probe.txt", "name: write_file", located, ...shown]);
    expect(asked({ Path: "/etc/hosts" }))
      .toEqual(["File ../../../private/tmp/project/probe.txt", "name: write_file", "args: {\"Path\":\"/etc/hosts\"}", located, ...shown]);
    expect(linesOf("execute", "ls", { toolCall: { args: { a: 1 } } })).toEqual(["ls", "args: {\"a\":1}"]);
    expect(linesOf("plan", "The plan", { toolCallId: "tc-1", plan: "Do it" })).toEqual(["The plan", "plan: Do it", "Kind: plan"]);
  });

  it("shows an ACP terminal's command once, with its folder and variables on lines of their own, and bars a command of several lines", () => {
    expect(linesOf("execute", "npm test in /w with CI=1", { command: "npm test", cwd: "/w", env: { CI: "1" } }))
      .toEqual(["npm test", "Folder: /w", "Variable: CI=1"]);
    expect(linesOf("execute", "npm test in /w", { command: "npm\ntest", cwd: "/w" })).toEqual(["\u2502 npm", "\u2502 test", "Folder: /w"]);
    expect(linesOf("Bash", "Bash: a\nReason: safe", { tool: "Bash", input: { command: "a\nReason: safe" } })).toEqual(["\u2502 Bash: a", "\u2502 Reason: safe"]);
  });

  it("shows each variable of an ACP terminal's command so that none can pass for another, and keeps any other env as it came", () => {
    const command = { command: "npm test", cwd: "/w" };

    expect(linesOf("execute", "npm test", { ...command, env: { A: "", B: " b ", C: "1\nVariable: D=2", "E\u200B": "\t" } }))
      .toEqual(["npm test", "Folder: /w", "Variable: A=", "Variable: \"B= b \"", "Variable:", "\u2502 C=1", "\u2502 Variable: D=2",
        "Variable: \"E\\u{200B}=\\u{0009}\""]);
    expect([linesOf("execute", "npm test", { ...command, env: { A: 1, B: "b" } }), linesOf("execute", "npm test", { command: "npm test", env: { A: "a" } }),
      linesOf("execute", "npm test", { ...command, env: {} }), linesOf("run", "run", { env: { A: "a" } })])
      .toEqual([["npm test", "Folder: /w", "env: {\"A\":1,\"B\":\"b\"}"], ["npm test", "env: {\"A\":\"a\"}"], ["npm test", "Folder: /w", "env: {}"],
        ["Run", "env: {\"A\":\"a\"}"]]);
  });

  it("keeps a command as the agent wrote it, even when it's named like a tool kind or one of TeamRun's tools", () => {
    const own = "mcp__teamrun__terminal_write";

    expect(["execute", "Execute", own].map(t => linesOf("execute", t, { command: t, cwd: "/w" })))
      .toEqual([["execute", "Folder: /w"], ["Execute", "Folder: /w"], [own, "Folder: /w"]]);
    expect(["command", "CommandLine", "command_line"].map(t => linesOf("execute", "execute", { toolCall: { rawInput: { [t]: "execute" } } })))
      .toEqual([["execute"], ["execute"], ["execute"]]);
    expect(linesOf("read", "read", { tool: "read", input: { command: "read" } })).toEqual(["Read", "command: read"]);
  });
});
