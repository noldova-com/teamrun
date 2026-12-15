/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalScope, ApprovalStatus, PermissionDetail, PermissionDetailKind, PermissionPayload,
  PermissionRisk as RequestRisk, QuestionOption
} from "@noldova/teamrun.protocol";
import { PermissionEffect, type PermissionRequest, PermissionRisk, PermissionScope, PermissionStatus } from "@noldova/ui.components.angular";

import { ApprovalAnswer } from "../../../src/app/models/approval-answer";
import { ApprovalPermission } from "../../../src/app/models/approval-permission";
import { UnseenCharacters } from "../../../src/app/models/unseen-characters";
import { Resources } from "../../../src/resources";
import { ProviderAsk } from "../../fixtures/provider-ask.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ApprovalPermission", () => {
  const ofKind = (kind: ApprovalKind): Approval => new Approval("ap1", "m2", kind, "native", "summary", null, SampleData.approval.options, ApprovalStatus.Pending,
    null, SampleData.timestamp, null);
  const asking = (title: string, payload: PermissionPayload): Approval => new Approval("ap1", "m2", ApprovalKind.Permission, "teamrun.deleteChat", title,
    payload.toJson(), [
      new ApprovalOption("allowOnce", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)
    ], ApprovalStatus.Pending, null, SampleData.timestamp, null);
  const permission = (risk: RequestRisk, details: readonly PermissionDetail[]): Approval =>
    asking("Delete the chat \"Old\"", new PermissionPayload("teamrun", "c1", risk, details));
  const served = (module: string, tool: string): Approval =>
    asking("Commit 2 files to dev8/1719-gemini-folder-trust", new PermissionPayload(module, "teamrun", RequestRisk.Medium, [], { tool, input: { message: "Fix" } }));

  it("asks for what the provider wants to do, in the teammate's name, with each option", () => {
    const request = ApprovalPermission.toRequest(SampleData.approval, "Alice", null, "Codex");

    expect([request.id, request.heading, request.details, request.description]).toEqual(["ap1", "Run a command", "run tests\nKind: exec", null]);
    expect([request.requester.name, request.requester.kind]).toEqual(["Alice", "Teammate"]);
    expect(request.options.map(t => [t.id, t.label, t.effect, t.scope])).toEqual([
      ["yes", "Approve", PermissionEffect.Allow, PermissionScope.Once],
      ["no", "Deny", PermissionEffect.Deny, PermissionScope.Once]
    ]);
    expect([request.status, request.decision, request.chosenOption]).toEqual([PermissionStatus.Pending, null, null]);
  });

  it("says the provider and the request's kind in plain words for each provider's own kind, and names that kind on the details' last line", () => {
    const ask = (kind: ApprovalKind, nativeKind: string): Approval => new Approval("ap1", "m2", kind, nativeKind, "summary", null, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const asks = [new ProviderAsk("Codex", ApprovalKind.Command, "commandExecution"), new ProviderAsk("Codex", ApprovalKind.FileChange, "fileChange"),
      new ProviderAsk("Codex", ApprovalKind.Tool, "elicitation"), new ProviderAsk("Claude Code", ApprovalKind.Command, "Bash"),
      new ProviderAsk("Claude Code", ApprovalKind.FileChange, "Edit"), new ProviderAsk("Claude Code", ApprovalKind.Tool, "WebFetch"),
      new ProviderAsk("Pi", ApprovalKind.Command, "bash"), new ProviderAsk("Pi", ApprovalKind.FileChange, "write"), new ProviderAsk("Copilot", ApprovalKind.Command, "execute"),
      new ProviderAsk("Antigravity", ApprovalKind.Tool, "read")];

    const requests = asks.map(t => ApprovalPermission.toRequest(ask(t.kind, t.nativeKind), "Alice", null, t.provider));

    expect(requests.map(t => t.kind)).toEqual(["Codex · command", "Codex · file change", "Codex · tool", "Claude Code · command", "Claude Code · file change",
      "Claude Code · tool", "Pi · command", "Pi · file change", "Copilot · command", "Antigravity · tool"]);
    expect(requests.map(t => [t.details, t.description])).toEqual(asks.map(t => [`summary\nKind: ${t.nativeKind}`, null]));
  });

  it("leaves the kind line out for a permission request no served call made, whose title says what it does, or without a provider's name", () => {
    const shown = [ApprovalPermission.toRequest(permission(RequestRisk.Low, []), "Alice", null, "Codex", "First"),
      ApprovalPermission.toRequest(SampleData.approval, "Alice", null), ApprovalPermission.toRequest(SampleData.approval, "Alice", null, " ")];

    expect(shown.map(t => t.kind)).toEqual([null, null, null]);
    expect(shown[0]?.heading).toBe("Delete the chat \"Old\"");
  });

  it("names under a served call's title its module by name, its tool, the teammate and the chat, never the action's ID", () => {
    const shown = [ApprovalPermission.toRequest(served("git", "git_commit"), "Codex", null, "Codex", "Gemini folder trust"),
      ApprovalPermission.toRequest(served("git-github", "github_pr_create"), "Codex", null, null, "Gemini folder trust"),
      ApprovalPermission.toRequest(served("git", "git_push"), "Codex", null, "Codex"),
      ApprovalPermission.toRequest(served("notes", "notes_delete"), "Alice", null, "Codex", "Docs typo")];

    expect(shown.map(t => t.kind))
      .toEqual(["Git · git_commit · Codex in \"Gemini folder trust\"", "GitHub · github_pr_create · Codex in \"Gemini folder trust\"",
      "Git · git_push · Codex", "notes · notes_delete · Alice in \"Docs typo\""]);
    expect(shown.map(t => [t.heading, t.details, t.description]))
      .toEqual(Array.from({ length: 4 }, () => ["Commit 2 files to dev8/1719-gemini-folder-trust", null, null]));
  });

  it("says which sub-agent asks, from a provider request's payload, and never for a permission request", () => {
    const asked = (kind: ApprovalKind, payload: JsonValue): Approval => new Approval("ap1", "m2", kind, "native", "summary", payload, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const named = asked(ApprovalKind.Tool, { tool: "Bash", subAgent: "Explore the parser" });

    expect(ApprovalPermission.toRequest(named, "Alice", null, "Codex").description).toBe("Explore the parser asks");
    expect([asked(ApprovalKind.Command, { subAgent: " " }), asked(ApprovalKind.Tool, ["Explore"]), asked(ApprovalKind.Tool, { subAgent: 3 }), asked(ApprovalKind.Tool, null),
      permission(RequestRisk.Low, [])].map(t => ApprovalPermission.subAgentOf(t))).toEqual([null, null, null, null, null]);
    expect(ApprovalPermission.toRequest(asked(ApprovalKind.Tool, { tool: "Bash" }), "Alice", null, "Codex").description).toBeNull();
    expect(ApprovalPermission.subAgentOf(new Approval("q1", "m2", ApprovalKind.Question, "AskUserQuestion", "Which platform?", { subAgent: "Explore the parser" },
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null,
      [new ApprovalQuestion("platform", "Platform", "Which platform?", [new QuestionOption("Web", "A browser")], false, false, false)]))).toBe("Explore the parser");
  });

  it("says which teammate sub-agent asks, the mode it runs in, and that TeamRun capped it below its own mode, escaped", () => {
    const zero = String.fromCodePoint(0x200b);
    const asked = (payload: JsonValue): Approval => new Approval("ap1", "m2", ApprovalKind.Command, "exec", "Run rm a.txt", payload, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const own = asked({ subAgent: "Check the tests", subAgentTeammate: "Dana", subAgentMode: "Ask before edits" });
    const capped = asked({ subAgent: "Fix the parser", subAgentTeammate: `Eve${zero}`, subAgentMode: "Ask before edits", subAgentCappedFrom: "Bypass permissions" });
    const modeless = asked({ subAgent: "Fix the parser", subAgentTeammate: "Eve" });

    expect([own, capped, modeless].map(t => ApprovalPermission.toRequest(t, "Alice", null, "Codex").description)).toEqual([
      "Dana, a sub-agent working on Check the tests, asks in Ask before edits.",
      `Eve${UnseenCharacters.escape(zero)}, a sub-agent working on Fix the parser, asks. Capped at Ask before edits, below its own mode, Bypass permissions.`,
      "Fix the parser asks"
    ]);
  });

  it("says why Claude Code asks from a provider request's payload, escaped, and nothing for an empty or unreadable reason", () => {
    const flip = String.fromCodePoint(0x202e);
    const payloads: JsonValue[] = [{ tool: "Bash", askReason: `Claude Code says: removes ${flip}files` }, { tool: "Bash", askReason: " " },
      { tool: "Bash", askReason: 3 }, { tool: "Bash", reason: "apply" }];
    const asked = payloads.map(t => new Approval("ap1", "m2", ApprovalKind.Command, "Bash", "Bash: rm -rf build", t, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null));

    expect(asked.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Claude Code").details))
      .toEqual(["Bash: rm -rf build\nWhy you're asked: Claude Code says: removes \\u{202E}files\nKind: Bash",
        ...Array.from({ length: 3 }, () => "Bash: rm -rf build\nKind: Bash")]);
  });

  it("says above a request's text that it is nested too deeply to show whole, before a sub-agent's line, and nothing of it for any other", () => {
    let input: JsonValue = {};
    for (let level = 1; level < 62; level++)
      input = { a: input };
    const ask = (payload: JsonValue): PermissionRequest => ApprovalPermission.toRequest(new Approval("ap1", "m2", ApprovalKind.Tool, "Deep", "Deep", payload,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null), "Alice", null, "Codex");
    const note = "Part of this request is nested too deeply to show. If you approve, the tool gets all of it.";

    expect([ask({ input }), ask({ input: { a: 1 } }), ask({ input, subAgent: "Explore" })].map(t => [t.description, t.details])).toEqual([
      [note, "Deep\nKind: Deep"], [null, "Deep\nKind: Deep"], [`${note} ${Resources.formatSubAgentAsks("Explore")}`, "Deep\nKind: Deep"]]);
  });

  it("shows a cut command whole from its payload, Claude's input command or Codex's command, and the summary when it holds no command", () => {
    const command = `echo ${"a".repeat(600)}`;
    const cut = [new Approval("ap1", "m2", ApprovalKind.Command, "Bash", `Bash: ${command.slice(0, 493)}…`, { tool: "Bash", input: { command } },
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null),
    new Approval("ap2", "m2", ApprovalKind.Command, "commandExecution", "Run command: echo a…", { command, cwd: "D:/w" }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null)];
    const kept = [{ reason: "apply" }, { command: 3 }, null, ["echo"]].map((t, i) => new Approval(`ap${String(i + 3)}`, "m2", ApprovalKind.FileChange,
      "fileChange", "Apply file changes: apply…", t, SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null));
    const whole = new Approval("ap7", "m2", ApprovalKind.Command, "Bash", "Bash: ls", { tool: "Bash", input: { command: "ls -la" } },
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);

    expect(cut.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Codex").details))
      .toEqual([`${command}\nKind: Bash`, `${command}\nKind: commandExecution`]);
    expect(kept.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Codex").details))
      .toEqual(Array.from({ length: 4 }, () => "Apply file changes: apply…\nKind: fileChange"));
    expect(ApprovalPermission.toRequest(whole, "Alice", null, "Codex").details).toBe("Bash: ls\nKind: Bash");
  });

  it("shows a cut terminal card's whole command, its folder and its variables from its input, and falls back as before without them", () => {
    const command = `node -e ${"a".repeat(600)}`;
    const payloads: readonly JsonValue[] = [{ command, cwd: "/w", env: { NODE_OPTIONS: "--require=./x.js", PATH: "/tmp" } }, { command, cwd: "/w" },
      { command }, null];
    const cards = payloads.map((t, i) => new Approval(`ap${String(i + 1)}`, "m2", ApprovalKind.Command, "execute", `${command.slice(0, 499)}…`, t,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null));

    expect(cards.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Agent").details)).toEqual([
      `${command} in /w with NODE_OPTIONS=--require=./x.js, PATH=/tmp\nKind: execute`, `${command} in /w\nKind: execute`,
      `${command}\nKind: execute`, `${command.slice(0, 499)}…\nKind: execute`]);
  });

  it("escapes unseen characters in a provider's summary and command, the sub-agent's name, a permission's title and the chat title under it", () => {
    const flip = String.fromCodePoint(0x202e);
    const zero = String.fromCodePoint(0x200b);
    const provider = new Approval("ap1", "m2", ApprovalKind.Command, "Bash", `Bash: rm ${flip}fdp.exe…`,
      { tool: "Bash", input: { command: `rm ${flip}fdp.exe${zero}` }, subAgent: `Explore${zero}` }, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
    const tool = new Approval("ap2", "m2", ApprovalKind.Tool, "WebFetch", `WebFetch (url: https://a.test/${String.fromCodePoint(0xe0041)})`, null,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const titled = asking(`Delete the chat ${flip}"Old"`, new PermissionPayload("git", "teamrun", RequestRisk.Medium, [], { tool: "git_commit", input: {} }));

    const shown = ApprovalPermission.toRequest(provider, "Alice", null, "Claude Code");
    const permissionShown = ApprovalPermission.toRequest(titled, "Codex", null, "Codex", `x" · Low risk${flip}`);

    expect([shown.details, shown.description]).toEqual(["rm \\u{202E}fdp.exe\\u{200B}\nKind: Bash", "Explore\\u{200B} asks"]);
    expect(ApprovalPermission.toRequest(tool, "Alice", null, "Claude Code").details).toBe("WebFetch (url: https://a.test/\\u{E0041})\nKind: WebFetch");
    expect([permissionShown.heading, permissionShown.kind])
      .toEqual(["Delete the chat \\u{202E}\"Old\"", "Git · git_commit · Codex in \"x\" · Low risk\\u{202E}\""]);
  });

  it("shows an ACP agent's cut command whole from its tool call's raw input, under each name the agents give it", () => {
    const command = `rm ${"x".repeat(600)}`;
    const cut = ["command", "CommandLine", "command_line"].map(t => new Approval("ap1", "m2", ApprovalKind.Command, "execute",
      `Run: ${command.slice(0, 494)}…`, { sessionId: "s1", toolCall: { toolCallId: "t1", rawInput: { [t]: command } } }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null));
    const bare = new Approval("ap2", "m2", ApprovalKind.Command, "execute", "Run: rm x…", { sessionId: "s1", toolCall: ["rm"] }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);

    expect(cut.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Grok").details)).toEqual(Array.from({ length: 3 }, () => `${command}\nKind: execute`));
    expect(ApprovalPermission.toRequest(bare, "Alice", null, "Grok").details).toBe("Run: rm x…\nKind: execute");
  });

  it("keeps a cut summary when a Claude or Pi tool's input names its value an ACP agent's command field, outside a tool call's raw input", () => {
    const summary = `mcp__x__run (command_line: ${"x".repeat(199)}…, mode: fast)`;
    const cut = ["CommandLine", "command_line"].map(t => new Approval("ap1", "m2", ApprovalKind.Tool, "mcp__x__run", summary,
      { tool: "mcp__x__run", input: { [t]: "y".repeat(600), mode: "fast" } }, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null));
    const top = new Approval("ap2", "m2", ApprovalKind.Tool, "run", summary, { command_line: "y".repeat(600) }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);

    expect([...cut, top].map(t => ApprovalPermission.toRequest(t, "Alice", null, "Claude Code").details))
      .toEqual([`${summary}\nKind: mcp__x__run`, `${summary}\nKind: mcp__x__run`, `${summary}\nKind: run`]);
  });

  it("escapes unseen characters in the native kind line and in each option's label", () => {
    const flip = String.fromCodePoint(0x202e);
    const approval = new Approval("ap1", "m2", ApprovalKind.Tool, `read${flip}`, "Read a.ts", null, [
      new ApprovalOption("yes", `Allow${String.fromCodePoint(0x200b)}`, ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("no", `Deny${flip}`, ApprovalOutcome.Denied, ApprovalScope.Once)
    ], ApprovalStatus.Pending, null, SampleData.timestamp, null);

    const request = ApprovalPermission.toRequest(approval, "Alice", null, "Antigravity");

    expect(request.details).toBe("Read a.ts\nKind: read\\u{202E}");
    expect(request.options.map(t => t.label)).toEqual(["Allow\\u{200B}", "Deny\\u{202E}"]);
  });

  it("leaves the risk unknown, so a deny is the default, and heads each request by its kind", () => {
    const requests = [ApprovalKind.Command, ApprovalKind.FileChange, ApprovalKind.Tool].map(t => ApprovalPermission.toRequest(ofKind(t), "Alice", null, "Codex"));

    expect(requests.map(t => [t.risk, t.heading])).toEqual([
      [null, "Run a command"],
      [null, "Change files"],
      [null, "Use a tool"]
    ]);
    expect(requests.map(t => t.defaultOption?.id ?? null)).toEqual(["no", "no", "no"]);
  });

  it("keeps a once or always option's scope and leaves a session option's scope unknown", () => {
    const options = [
      new ApprovalOption("accept", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("acceptForSession", "Allow for this session", ApprovalOutcome.Approved, ApprovalScope.Session),
      new ApprovalOption("always", "Always allow", ApprovalOutcome.Approved, ApprovalScope.Always)
    ];
    const approval = new Approval("ap1", "m2", ApprovalKind.Command, "native", "summary", null, options, ApprovalStatus.Pending, null, SampleData.timestamp, null);

    expect(ApprovalPermission.toRequest(approval, "Alice", null, "Codex").options.map(t => [t.id, t.scope])).toEqual([
      ["accept", PermissionScope.Once],
      ["acceptForSession", null],
      ["always", PermissionScope.Always]
    ]);
  });

  it("draws a module's allow-always label as an allow and its take-over label as a deny, each with its own label for a scope", () => {
    const approval = new Approval("ap1", "m2", ApprovalKind.Permission, "browser.type", "Type into \"Card number\"",
      { module: "browser", subject: "pay.example.com", risk: "High", details: [] }, [
        new ApprovalOption("allowOnce", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once),
        new ApprovalOption("allowAlways", "Allow this site for the project", ApprovalOutcome.Approved, ApprovalScope.Session),
        new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once),
        new ApprovalOption("takeOver", "I'll type it myself", ApprovalOutcome.Denied, ApprovalScope.Session)
      ], ApprovalStatus.Pending, null, SampleData.timestamp, null);

    expect(ApprovalPermission.toRequest(approval, "Alice", null, "Codex").options.map(t => [t.id, t.label, t.effect, t.scope])).toEqual([
      ["allowOnce", "Allow once", PermissionEffect.Allow, PermissionScope.Once],
      ["allowAlways", "Allow this site for the project", PermissionEffect.Allow, null],
      ["deny", "Deny", PermissionEffect.Deny, PermissionScope.Once],
      ["takeOver", "I'll type it myself", PermissionEffect.Deny, null]
    ]);
  });

  it("heads a permission request by its title and shows its risk, its details with a secret hidden and without the action's ID, and when it expires", () => {
    const request = ApprovalPermission.toRequest(permission(RequestRisk.Medium, [new PermissionDetail("Chat", PermissionDetailKind.Text, "Old"),
      new PermissionDetail("Token", PermissionDetailKind.Secret, null)]),
      "Alice", null, "Codex");

    expect([request.heading, request.risk, request.details, request.description]).toEqual(["Delete the chat \"Old\"", PermissionRisk.Medium,
      "Chat: Old\nToken: hidden", null]);
    expect(request.expiresAt?.toISOString()).toBe("2026-09-10T08:05:00.000Z");
    expect(request.options.map(t => [t.id, t.effect, t.scope])).toEqual([["allowOnce", PermissionEffect.Allow, PermissionScope.Once],
      ["deny", PermissionEffect.Deny, PermissionScope.Once]]);
  });

  it("shows a detail its module marks bare as its value alone, escaped, each detail a block of its own, and keeps a bare secret's label", () => {
    const request = ApprovalPermission.toRequest(permission(RequestRisk.Medium, [
      new PermissionDetail("Message", PermissionDetailKind.AgentText, "Fix the header\u202E", true),
      new PermissionDetail("Files", PermissionDetailKind.Code, "M src/header.ts\nA src/footer.ts", true),
      new PermissionDetail("Author", PermissionDetailKind.Text, "A Person"),
      new PermissionDetail("Token", PermissionDetailKind.Secret, null, true)]), "Alice", null, "Codex");

    expect(request.details).toBe("\u2502 Fix the header\\u{202E}\n\nM src/header.ts\nA src/footer.ts\n\nAuthor: A Person\n\nToken: hidden");
  });

  it("sets every line of a bare message apart with a bar, so a message whose lines look like files never reads as the file list", () => {
    const request = ApprovalPermission.toRequest(permission(RequestRisk.Medium, [
      new PermissionDetail("Message", PermissionDetailKind.AgentText, "Tidy up\n\nM src/safe.ts\nD src/keys.ts", true),
      new PermissionDetail("Files", PermissionDetailKind.Code, "M src/keys.ts", true)]), "Alice", null, "Codex");

    expect(request.details).toBe("\u2502 Tidy up\n\u2502 \n\u2502 M src/safe.ts\n\u2502 D src/keys.ts\n\nM src/keys.ts");
  });

  it("keeps the label of a bare detail whose value is blank, and lines up details one under another when none shows bare", () => {
    const blank = ApprovalPermission.toRequest(permission(RequestRisk.Medium, [new PermissionDetail("Message", PermissionDetailKind.AgentText, " ", true),
      new PermissionDetail("Files", PermissionDetailKind.Code, String.empty, true), new PermissionDetail("Author", PermissionDetailKind.Text, "A Person")]),
      "Alice", null, "Codex");

    expect(blank.details).toBe("Message:  \nFiles: \nAuthor: A Person");
  });

  it("puts a multiline value's label on its own line and bars each of its lines, so no line of a command or a reason reads as another detail", () => {
    const request = ApprovalPermission.toRequest(permission(RequestRisk.High, [
      new PermissionDetail("Command", PermissionDetailKind.Code, "npm test\nFolder: /etc"),
      new PermissionDetail("Folder", PermissionDetailKind.Code, "/work/site"),
      new PermissionDetail("What it's for", PermissionDetailKind.AgentText, "Run the tests.\nCommand: rm -rf /\nFolder: /")]), "Alice", null, "Codex");

    expect(request.details).toBe(["Command:", "\u2502 npm test", "\u2502 Folder: /etc", "Folder: /work/site", "What it's for:", "\u2502 Run the tests.",
      "\u2502 Command: rm -rf /", "\u2502 Folder: /"].join("\n"));
  });

  it("shows each control and bidirectional control character in a detail's value escaped, keeping its line breaks and backslashes", () => {
    const value = ["git commit -m \"a", "\tb\"", String.fromCodePoint(0x202e), "exe.txt", String.fromCodePoint(0x2066), "C:\\x\r\n2nd", String.fromCodePoint(0), "\n3rd",
      String.fromCodePoint(0xe0041), String.fromCodePoint(0x200f)].join(String.empty);
    const request = ApprovalPermission.toRequest(permission(RequestRisk.Medium, [new PermissionDetail("Command", PermissionDetailKind.Code, value)]), "Alice", null, "Codex");

    expect(request.details).toBe("Command:\n\u2502 git commit -m \"a\\tb\"\\u{202E}exe.txt\\u{2066}C:\\x\n\u2502 2nd\\u{0000}\n\u2502 3rd\\u{E0041}\\u{200F}");
  });

  it("escapes a lone carriage return, the line and paragraph separators and next line in every kind of detail, and shows visible text outside ASCII as it is", () => {
    const visible = "café שלום مرحبا 🙂 👍🏽";
    const separated = ["a", "\r", "b", String.fromCodePoint(0x2028), "c", String.fromCodePoint(0x2029), "d", String.fromCodePoint(0x85), "e"].join(String.empty);
    const request = ApprovalPermission.toRequest(permission(RequestRisk.Medium, [new PermissionDetail("Chat", PermissionDetailKind.Text, separated),
      new PermissionDetail("Command", PermissionDetailKind.Code, visible)]), "Alice", null, "Codex");

    expect(request.details).toBe(`Chat: a\\rb\\u{2028}c\\u{2029}d\\u{0085}e\nCommand: ${visible}`);
  });

  it("marks a high-risk permission request by its risk alone, with no description line, and shows no details when it has none", () => {
    const requests = [RequestRisk.Low, RequestRisk.High].map(t => ApprovalPermission.toRequest(permission(t, []), "Alice", null, "Codex"));

    expect(requests.map(t => [t.risk, t.details, t.description])).toEqual([
      [PermissionRisk.Low, null, null],
      [PermissionRisk.High, null, null]
    ]);
  });

  it("shows the person's answer while a pending approval is sent, or failed to send", () => {
    const answeredAt = new Date("2026-09-10T08:30:00.000Z");
    const sending = ApprovalAnswer.sending("yes", answeredAt);

    const shown = [sending, sending.failed()].map(t => ApprovalPermission.toRequest(SampleData.approval, "Alice", t, "Codex"));

    expect(shown.map(t => [t.status, t.chosenOption?.id, t.decision?.decidedBy, t.decision?.decidedAt.toISOString()])).toEqual([
      [PermissionStatus.Sending, "yes", "You", "2026-09-10T08:30:00.000Z"],
      [PermissionStatus.SendFailed, "yes", "You", "2026-09-10T08:30:00.000Z"]
    ]);
  });

  it("puts on no line a request that leaves something out in its middle, or whose command has a line break or hidden character not shown", () => {
    const flip = String.fromCodePoint(0x202e);
    const asked = (summary: string, payload: JsonValue, kind: ApprovalKind = ApprovalKind.Command, native: string = "Bash"): Approval =>
      new Approval("ap1", "m2", kind, native, summary, payload, SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const hidden = [asked("save_note (title: Trail, folder: notes, pin: true, color: red, …)", null, ApprovalKind.Tool),
      asked(`save_note (text: ${"a".repeat(200)}…, pin: true)`, null, ApprovalKind.Tool),
      asked("echo done rm -rf build", { command: "echo done\nrm -rf build" }), asked("echo done rm -rf build", { command: "echo done\rrm -rf build" }),
      asked("echo done rm -rf build", { toolCall: { rawInput: { command: "echo done\nrm -rf build" } } }), asked("npm  test", { command: `npm ${flip}test` }),
      asked("npm test in /work a", { command: "npm test", cwd: "/work\na" }, ApprovalKind.Command, Resources.approvalTerminalNativeKind)];

    expect(hidden.map(t => ApprovalPermission.lineOf(t))).toEqual(hidden.map(() => null));
    const whole = [asked("npm test", { command: "npm test\n" }), asked("npm test", { toolCall: { rawInput: { command: "npm test" } } })];
    expect(whole.map(t => ApprovalPermission.lineOf(t)))
      .toEqual(["npm test", "npm test"]);
  });

  it("puts on one line only a whole command, file change or tool with no sub-agent or reason, and reads a permission request by its title", () => {
    const flip = String.fromCodePoint(0x202e);
    const asked = (kind: ApprovalKind, summary: string, payload: JsonValue = null): Approval => new Approval("ap1", "m2", kind, "Bash", summary, payload,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const requests = [asked(ApprovalKind.Command, "npm test"), asked(ApprovalKind.FileChange, "src/a.ts"), asked(ApprovalKind.Tool, "Read notes"),
      asked(ApprovalKind.Command, "npm run docs:build…", { command: "npm run docs:build" }), asked(ApprovalKind.Command, "npm run docs:build…"),
      asked(ApprovalKind.Command, "npm test\nnpm run lint"), asked(ApprovalKind.Command, `npm ${flip}test`),
      asked(ApprovalKind.Command, "npm test", { subAgent: "Explore the parser" }), asked(ApprovalKind.Command, "npm test", { askReason: "It removes files" }),
      permission(RequestRisk.High, [])];

    expect(requests.map(t => ApprovalPermission.lineOf(t)))
      .toEqual(["npm test", "src/a.ts", "Read notes", "npm run docs:build", null, null, null, null, null, null]);
    expect(requests.map(t => ApprovalPermission.wordsOf(t)).slice(3)).toEqual(["npm run docs:build", "npm run docs:build…", "npm test\nnpm run lint",
      UnseenCharacters.escape(`npm ${flip}test`), "npm test", "npm test", "Delete the chat \"Old\""]);
  });

  it("shows a withdrawn request's status without a decision", () => {
    const withdrawn = new ApprovalAnswer("", PermissionStatus.Withdrawn, new Date(SampleData.timestamp));
    const shown = ApprovalPermission.toRequest(SampleData.approval, "Alice", withdrawn, "Codex");

    expect([shown.status, shown.decision, shown.chosenOption]).toEqual([PermissionStatus.Withdrawn, null, null]);
  });
});
