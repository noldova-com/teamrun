/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import {
  Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalQuestion, ApprovalRefusal, ApprovalScope, ApprovalStatus, ContentClip, PermissionDetail, PermissionDetailKind,
  PermissionPayload, PermissionRisk as RequestRisk, QuestionOption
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

  it("shows a final refusal without adding a choice to the saved request", () => {
    const pending = permission(RequestRisk.High, []);
    const denied = pending.withRefusal(null, SampleData.timestamp, ApprovalRefusal.ModeChanged);
    const before = denied.toJson();
    const card = ApprovalPermission.toRequest(denied, "Bob", null);

    expect(card.status).toBe(PermissionStatus.Decided);
    expect(card.decision?.decidedBy).toBe("TeamRun");
    expect(denied.toJson()).toEqual(before);
  });

  it("keeps a mode refusal distinct from a withdrawal on a permission card", () => {
    const pending = permission(RequestRisk.High, []);
    const answer = new ApprovalAnswer("deny", PermissionStatus.Decided, new Date(SampleData.timestamp));
    const denied = ApprovalPermission.toRequest(pending.withRefusal("deny", SampleData.timestamp, ApprovalRefusal.ModeChanged), "Bob", answer);
    const withdrawn = ApprovalPermission.toRequest(pending.withRefusal(null, SampleData.timestamp, ApprovalRefusal.Withdrawn), "Bob", null);

    expect(denied.description).toBe("TeamRun denied this request because the permission mode changed.");
    expect(denied.decision?.decidedBy).toBe("TeamRun");
    expect(withdrawn.description).toBe("This request was withdrawn before it was answered.");
    expect(withdrawn.status).toBe(PermissionStatus.Withdrawn);
  });

  it("heads a request by the words that say its keys are hidden, and leaves their own row out then", () => {
    const own = asking("Send keys to a terminal", new PermissionPayload("terminal", null, RequestRisk.High,
      [new PermissionDetail("Terminal", PermissionDetailKind.Text, "Build"), new PermissionDetail("Keys", PermissionDetailKind.Secret, null)]));
    const requests = [own, SampleData.approval].flatMap(t => [null, "Keys hidden"].map(words =>
      ApprovalPermission.toRequest(t, "Alice", null, null, null, words)));

    expect(requests.map(t => [t.heading, t.details])).toEqual([["Send keys to a terminal", "Terminal: Build\nKeys: hidden"], ["Keys hidden", "Terminal: Build"],
      ["Run a command", "run tests\nKind: exec"], ["Run a command", "Keys hidden\nKind: exec"]]);
  });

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

  it("says the provider and the request's kind in plain words, and names the provider's own kind on the last line when it says more", () => {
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
    expect(requests.map(t => [t.details, t.description])).toEqual(asks
      .map(t => [["commandExecution", "fileChange", "elicitation", "execute"].includes(t.nativeKind) ? "summary" : `summary\nKind: ${t.nativeKind}`,
        t.nativeKind === "fileChange" ? Resources.formatApprovalFilesUnnamed("Codex") : null]));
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
      .toEqual(["Bash: rm -rf build\nWhy you're asked: Claude Code says: removes \\u{202E}files",
        ...Array.from({ length: 2 }, () => "Bash: rm -rf build"), "Bash: rm -rf build\nReason: apply"]);
  });

  it("says above a request's text that it is nested too deeply to show whole, before a sub-agent's line, and nothing of it for any other", () => {
    let input: JsonValue = {};
    for (let level = 1; level < 62; level++)
      input = { a: input };
    const ask = (payload: JsonValue): PermissionRequest => ApprovalPermission.toRequest(new Approval("ap1", "m2", ApprovalKind.Tool, "Deep", "Deep", payload,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null), "Alice", null, "Codex");
    const deep = "Deep\na: {…}";
    const note = "Part of this request is nested too deeply to show. If you allow it, the tool gets all of it.";

    expect([ask({ input }), ask({ input: { a: 1 } }), ask({ input, subAgent: "Explore" })]
      .map(t => [t.description, t.details?.replace(/\{.*\}/u, "{…}")])).toEqual([
      [note, deep], [null, "Deep\na: 1"], [`${note} ${Resources.formatSubAgentAsks("Explore")}`, deep]]);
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
      .toEqual([`${command}\nKind: Bash`, `${command}\nFolder: D:/w`]);
    expect(kept.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Codex").details))
      .toEqual(["\nReason: apply", "\ncommand: 3", String.empty, "\nInput: [\"echo\"]"].map(t => `Apply file changes: apply…${t}`));
    expect(ApprovalPermission.toRequest(whole, "Alice", null, "Codex").details).toBe("Bash: ls\ncommand: ls -la");
  });

  it("shows a terminal card's whole command, with its folder and its variables on lines of their own, and falls back as before without them", () => {
    const command = `node -e ${"a".repeat(600)}`;
    const payloads: readonly JsonValue[] = [{ command, cwd: "/w", env: { NODE_OPTIONS: "--require=./x.js", PATH: "/tmp" } }, { command, cwd: "/w" },
      { command }, null];
    const cards = payloads.map((t, i) => new Approval(`ap${String(i + 1)}`, "m2", ApprovalKind.Command, "execute", `${command.slice(0, 499)}…`, t,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null));

    expect(cards.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Agent").details)).toEqual([
      `${command}\nFolder: /w\nVariable: NODE_OPTIONS=--require=./x.js\nVariable: PATH=/tmp`, `${command}\nFolder: /w`,
      `${command}`, `${command.slice(0, 499)}…`]);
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

    expect(cut.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Grok").details)).toEqual(Array.from({ length: 3 }, () => `${command}`));
    expect(ApprovalPermission.toRequest(bare, "Alice", null, "Grok").details).toBe("Run: rm x…\ntoolCall: [\"rm\"]");
  });

  it("lists a tool's inputs in place of a cut summary, and takes no command for it from a field only an ACP agent's raw input names so", () => {
    const summary = `mcp__x__run (command_line: ${"x".repeat(199)}…, mode: fast)`;
    const cut = ["CommandLine", "command_line"].map(t => new Approval("ap1", "m2", ApprovalKind.Tool, "mcp__x__run", summary,
      { tool: "mcp__x__run", input: { [t]: "y".repeat(600), mode: "fast" } }, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null));
    const top = new Approval("ap2", "m2", ApprovalKind.Tool, "run", summary, { command_line: "y".repeat(600) }, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);

    expect([...cut, top].map(t => ApprovalPermission.toRequest(t, "Alice", null, "Claude Code").details))
      .toEqual([...["CommandLine", "command_line"].map(t => `mcp__x__run\n${t}: ${"y".repeat(600)}\nmode: fast`),
        `${summary}\ncommand_line: ${"y".repeat(600)}\nKind: run`]);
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

  it("heads a plan by what it asks, tells only what stands beside the plan, and gives the plan as it is", () => {
    const flip = String.fromCodePoint(0x202e);
    const plan = `# Move the cache\n\n1. Move\tit${flip}.`;
    const ask = (kind: ApprovalKind, payload: JsonValue): Approval => new Approval("ap1", "m2", kind, "ExitPlanMode", "Move the cache", payload, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const asked = [ask(ApprovalKind.Plan, { plan }), ask(ApprovalKind.Plan, { plan, input: { allowedPrompts: ["run tests"] }, subAgent: "Explorer", askReason: "To go on" }),
      ask(ApprovalKind.Plan, { plan: " " }), ask(ApprovalKind.Tool, { plan })];
    const requests = asked.map(t => ApprovalPermission.toRequest(t, "Alice", null, "Claude Code"));

    expect(requests.slice(0, 3).map(t => [t.heading, t.kind, t.details, t.description])).toEqual([
      ["Approve the plan", "Claude Code · plan", null, null],
      ["Approve the plan", "Claude Code · plan", `${Resources.askReasonLabel}: To go on\nallowedPrompts: ["run tests"]`, "Explorer asks"],
      ["Approve the plan", "Claude Code · plan", "Move the cache\nKind: ExitPlanMode", null]]);
    expect(requests[3]?.details).toContain("plan:");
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

  it("says above a permission request's details that a part isn't shown until every cut detail is whole", () => {
    const whole = permission(RequestRisk.Medium, [new PermissionDetail("Message", PermissionDetailKind.AgentText, "The whole message")]);
    const clip = new ContentClip("$.\"payload\".\"details\"[0].\"value\"", 5_000);
    const cut = new Approval("ap1", "m2", ApprovalKind.Permission, whole.nativeKind, whole.summary, whole.payload, whole.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null, [], null, false, [clip]);

    expect([cut, whole].map(t => ApprovalPermission.toRequest(t, "Alice", null).description)).toEqual([Resources.approvalPartialNote, null]);
  });

  it("says that the provider didn't say what it will do when the request's step has neither an input nor changes", () => {
    const ask = (payload: JsonValue): Approval => new Approval("ap1", "m2", ApprovalKind.Tool, "other", "summary", payload, SampleData.approval.options,
      ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const unsaid = [{ toolCall: { toolCallId: "t1" } }, { toolCall: { rawInput: {}, content: [] } }, { toolCall: { rawInput: " ", content: null } }];
    const said = [{ toolCall: { rawInput: { path: "a.txt" } } }, { toolCall: { content: [{ type: "diff", path: "a.txt", newText: "b" }] } },
      { toolCall: "t1" }, { other: 1 }, null];

    expect(unsaid.map(t => ApprovalPermission.toRequest(ask(t), "Alice", null, "Gemini").description))
      .toEqual(unsaid.map(() => Resources.formatApprovalUnsaid("Gemini")));
    expect(ApprovalPermission.toRequest(ask(unsaid[0] ?? null), "Alice", null).description).toBe(Resources.formatApprovalUnsaid(Resources.approvalUnnamedProvider));
    expect(said.map(t => ApprovalPermission.toRequest(ask(t), "Alice", null, "Gemini").description)).toEqual(said.map(() => null));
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

  it("sets every line of a bare file list apart with a bar when a name in it starts with a space, so it never reads as the rest of the name above", () => {
    const shown = (files: string): string => String(ApprovalPermission.toRequest(permission(RequestRisk.Low,
      [new PermissionDetail("Files", PermissionDetailKind.Code, files, true), new PermissionDetail("Hooks", PermissionDetailKind.Text, "None")]),
      "Alice", null, "Codex").details);

    expect(shown("notes/a trail.md\n    b.md\nc.md")).toBe("\u2502 notes/a trail.md\n\u2502     b.md\n\u2502 c.md\n\nHooks: None");
    expect(shown("a.md\n\u3000b.md")).toBe("\u2502 a.md\n\u2502 \u3000b.md\n\nHooks: None");
    expect(shown("a.md\n\u2800\u2800b.md")).toBe("\u2502 a.md\n\u2502 \u2800\u2800b.md\n\nHooks: None");
    expect(["\u3164", "\u115f", "\u1160", "\uffa0"].map(t => shown(`a.md\n${t}b.md`)))
      .toEqual(["3164", "115F", "1160", "FFA0"].map(t => `a.md\n\\u{${t}}b.md\n\nHooks: None`));
    expect([shown("a.md\nb c.md"), shown("    b.md")]).toEqual(["a.md\nb c.md\n\nHooks: None", "    b.md\n\nHooks: None"]);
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

    expect(request.details).toBe("Command:\n\u2502 git commit -m \"a\\u{0009}b\"\\u{202E}exe.txt\\u{2066}C:\\x\n" +
      "\u2502 2nd\\u{0000}\n\u2502 3rd\\u{E0041}\\u{200F}");
  });

  it("escapes a lone carriage return, the line and paragraph separators and next line in every kind of detail, and shows visible text outside ASCII as it is", () => {
    const visible = "café שלום مرحبا 🙂 👍🏽";
    const separated = ["a", "\r", "b", String.fromCodePoint(0x2028), "c", String.fromCodePoint(0x2029), "d", String.fromCodePoint(0x85), "e"].join(String.empty);
    const request = ApprovalPermission.toRequest(permission(RequestRisk.Medium, [new PermissionDetail("Chat", PermissionDetailKind.Text, separated),
      new PermissionDetail("Command", PermissionDetailKind.Code, visible)]), "Alice", null, "Codex");

    expect(request.details).toBe(`Chat: a\\u{000D}b\\u{2028}c\\u{2029}d\\u{0085}e\nCommand: ${visible}`);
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

  it("puts on one line only a command, file change or tool whose summary is recorded as whole, and nothing that can't be seen there", () => {
    const flip = String.fromCodePoint(0x202e);
    const asked = (summary: string, isWhole: boolean = true, kind: ApprovalKind = ApprovalKind.Command, payload: JsonValue = null): Approval =>
      new Approval("ap1", "m2", kind, "Bash", summary, payload, SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null, [], null,
        isWhole);
    const shown = [asked("npm  test"), asked("src/a.ts", true, ApprovalKind.FileChange), asked("save (note: wait…)", true, ApprovalKind.Tool),
      asked("npm test…", true, ApprovalKind.Command, { command: "npm test -- --watch" })];
    const hidden = [asked("npm test", false), asked("src/a.ts", false, ApprovalKind.FileChange), asked("save", false, ApprovalKind.Tool),
      asked("npm test\nnpm run lint"), asked("npm test\rnpm run lint"), asked(`npm ${flip}test`), asked("rm -r notes\\ "), asked(" npm test"),
      asked("Delete the chat", true, ApprovalKind.Permission)];

    expect(shown.map(t => ApprovalPermission.lineOf(t))).toEqual(["npm  test", "src/a.ts", "save (note: wait…)", "npm test…"]);
    expect(hidden.map(t => ApprovalPermission.lineOf(t))).toEqual(hidden.map(() => null));
  });

  it("never joins a command's folder to its words, so no command's text reads as another command in another folder", () => {
    const asked = (command: string, cwd: string): Approval => new Approval("ap1", "m2", ApprovalKind.Command, "commandExecution",
      `Run command: ${command}`, { command, cwd }, SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null, [], null, true);
    const approvals = [asked("rm -rf .", "/tmp/scratch"), asked("rm -rf . in /tmp/scratch", "/work"), asked("rm -rf . in  /tmp/scratch", "/work")];

    expect(approvals.map(t => [ApprovalPermission.lineOf(t), ApprovalPermission.folderOf(t, "/work")])).toEqual([
      ["Run command: rm -rf .", "/tmp/scratch"], ["Run command: rm -rf . in /tmp/scratch", null], ["Run command: rm -rf . in  /tmp/scratch", null]]);
  });

  it("heads Claude Code's and Codex's cards with the command as written, only a hidden character by its code", () => {
    const commands = ["printf '\\t\t'", "cd C:\\repos\\temp", "grep \"\\t\" a.txt", "printf '\\u{0009}\t'", "printf '\\n\\r\r'"];
    const shown = ["printf '\\t\\u{0009}'", "cd C:\\repos\\temp", "grep \"\\t\" a.txt", "printf '\\\\u{0009}\\u{0009}'", "printf '\\n\\r\\u{000D}'"];
    const headings = (nativeKind: string, prefix: string, payloadOf: (command: string) => JsonValue): readonly unknown[] => commands.map(t =>
      ApprovalPermission.toRequest(new Approval("ap1", "m2", ApprovalKind.Command, nativeKind, `${prefix}${t}`, payloadOf(t), SampleData.approval.options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null), "Alice", null, "Agent").details);

    expect(headings("Bash", "Bash: ", t => ({ tool: "Bash", input: { command: t } }))).toEqual(shown.map(t => `Bash: ${t}`));
    expect(headings("commandExecution", "Run command: ", t => ({ command: t, cwd: null }))).toEqual(shown.map(t => `Run command: ${t}`));
  });

  it("sets every line of a command of several lines apart with a bar, so none reads as the card's own folder", () => {
    const command = "ls\nFolder: /x";
    const asked = (nativeKind: string, summary: string): string | null => ApprovalPermission.toRequest(new Approval("ap1", "m2", ApprovalKind.Command,
      nativeKind, summary, { command, cwd: "/w" }, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null), "Alice", null, "Agent").details;

    expect([asked("commandExecution", `Run command: ${command}`), asked("execute", `${command} in /w`)])
      .toEqual(["│ Run command: ls\n│ Folder: /x\nFolder: /w", "│ ls\n│ Folder: /x\nFolder: /w"]);
  });

  it("says when a Codex file change names no files, and nothing of it when it does or for another request", () => {
    const note = " didn't say which files it wants to change. If you allow this, it can change any of them.";
    const described = (kind: string, payload: JsonValue, provider: string | null): string | null => ApprovalPermission.toRequest(
      new Approval("ap1", "m2", ApprovalKind.FileChange, kind, "Apply file changes", payload, SampleData.approval.options, ApprovalStatus.Pending, null,
        SampleData.timestamp, null), "Alice", null, provider).description;

    expect([{ reason: "apply" }, { changes: [] }, null].map(t => described("fileChange", t, "Codex")))
      .toEqual([`Codex${note}`, `Codex${note}`, `Codex${note}`]);
    expect([null, " "].map(t => described("fileChange", {}, t))).toEqual([`The provider${note}`, `The provider${note}`]);
    expect([described("fileChange", { changes: [{ path: "a.ts", kind: "add", diff: "a" }] }, "Codex"), described("fileChange", { changes: "a.ts" }, "Codex"),
      described("Write", {}, "Codex")]).toEqual([null, null, null]);
  });

  it("names a request by its whole command, also when its summary is cut, and a permission request by its title", () => {
    const flip = String.fromCodePoint(0x202e);
    const asked = (summary: string, payload: JsonValue = null): Approval => new Approval("ap1", "m2", ApprovalKind.Command, "Bash", summary, payload,
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null);
    const requests = [asked("npm run docs:build…", { command: "npm run docs:build" }), asked("npm run docs:build…"), asked("npm test\nnpm run lint"),
      asked("npm te…", { toolCall: { rawInput: { command: "npm test" } } }), asked(`npm ${flip}test`), permission(RequestRisk.High, [])];

    expect(requests.map(t => ApprovalPermission.wordsOf(t))).toEqual(["npm run docs:build", "npm run docs:build…", "npm test\nnpm run lint", "npm test",
      UnseenCharacters.escape(`npm ${flip}test`), "Delete the chat \"Old\""]);
  });

  it("says when a part of a request isn't here, beside its other notes", () => {
    const partial = new Approval("ap1", "m2", ApprovalKind.Tool, "Write", "Write: a.txt", { tool: "Write", input: { file_path: "a.txt", content: "abc…" } },
      SampleData.approval.options, ApprovalStatus.Pending, null, SampleData.timestamp, null, [], null, false,
      [new ContentClip("$.\"payload\".\"input\".\"content\"", 9_000)]);

    expect(ApprovalPermission.toRequest(partial, "Alice", null, "Claude Code").description)
      .toBe("Part of this request isn't shown here. If you allow it, the tool gets all of it.");
  });

  it("shows a withdrawn request's status without a decision", () => {
    const withdrawn = new ApprovalAnswer("", PermissionStatus.Withdrawn, new Date(SampleData.timestamp));
    const shown = ApprovalPermission.toRequest(SampleData.approval, "Alice", withdrawn, "Codex");

    expect([shown.status, shown.decision, shown.chosenOption]).toEqual([PermissionStatus.Withdrawn, null, null]);
  });
});
