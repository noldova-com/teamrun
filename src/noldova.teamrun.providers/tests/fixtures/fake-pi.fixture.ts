/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { execSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { FakeProgram } from "./fake-program.fixture.js";

type Json = { [key: string]: unknown };

export class FakePi {
  private static readonly STARTING_MODEL: Json = { id: "sonnet-9", name: "Sonnet 9", provider: "anthropic", reasoning: true, input: ["text", "image"], contextWindow: 200000 };
  private static readonly EXTENSION_MODEL: Json = { id: "model-1", provider: "from-an-extension", reasoning: true };
  private static readonly MODELS: readonly Json[] = [
    FakePi.STARTING_MODEL,
    { id: "gpt-9", provider: "openai", reasoning: false, contextWindow: 400000 },
    { id: "gpt-10", provider: "openai", reasoning: true, thinkingLevelMap: { minimal: null, xhigh: "xhigh", max: null } }];
  private static readonly COMMANDS: readonly Json[] = [
    { name: "skill:review", description: "Review the change", source: "skill", sourceInfo: { path: "/home/user/.pi/agent/skills/review/SKILL.md", source: "local",
      scope: "user", origin: "top-level" } },
    { name: "fix-tests", source: "prompt", sourceInfo: { path: "/home/user/project/.pi/prompts/fix-tests.md", source: "local", scope: "project", origin: "top-level" } },
    { name: "bookmark", source: "extension", sourceInfo: { path: "/home/user/.pi/agent/extensions/bookmark.ts", source: "local", scope: "user", origin: "top-level" } }];
  private readonly program: FakeProgram;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly scenario: string;
  private readonly log: string | undefined;
  private readonly sessions: string;
  private model: Json = FakePi.STARTING_MODEL;
  private available: readonly Json[] = FakePi.MODELS;
  private thinkingLevel: string = "medium";
  private sessionFile: string | null = null;
  private holding: boolean = false;
  private approval: ((confirmed: boolean) => void) | null = null;
  private dialogs: string[] = [];
  private compacting: ((error: string) => void) | null = null;
  private refusing: ((error: string) => void) | null = null;
  private buffer: string = "";

  public constructor(program: FakeProgram) {
    this.program = program;
    this.environment = program.environment;
    this.scenario = this.environment["TEAMRUN_FAKE_PI_TURN"] ?? "text";
    this.log = this.environment["TEAMRUN_FAKE_PI_LOG"];
    this.sessions = this.environment["TEAMRUN_FAKE_PI_SESSIONS"] ?? program.directory;
  }

  public run(): void {
    const args = this.program.arguments;
    if (args.includes("--version")) {
      if (this.environment["TEAMRUN_FAKE_PI_VERSION"] === "hang") {
        this.program.stay();
        return;
      }
      this.program.write(`${this.environment["TEAMRUN_FAKE_PI_VERSION"] ?? "1.4.0"}\n`);
      this.program.exit(0);
      return;
    }
    if (args[0] === "auth") {
      const key = this.keyOf(args[3] ?? "");
      this.record({ argv: args, agentDir: this.environment["PI_CODING_AGENT_DIR"] ?? null, ...Object.isNull(key) ? {} : { key } });
      const answer = this.environment["TEAMRUN_FAKE_PI_AUTH"] ?? "ready";
      if (answer === "hang") {
        this.program.stay();
        return;
      }
      this.program.write(`${JSON.stringify({ status: answer })}\n`);
      this.program.exit(answer === "ready" ? 0 : answer === "not_ready" ? 1 : 2);
      return;
    }
    this.record({ argv: args, cwd: this.program.directory, agentDir: this.environment["PI_CODING_AGENT_DIR"] ?? null, mode: this.environment["TEAMRUN_PI_MODE"] ?? null,
      extra: this.environment["TEAMRUN_FAKE_PI_EXTRA"] ?? null, toolsUrl: this.environment["TEAMRUN_PI_TOOLS_URL"] ?? null,
      toolsToken: this.environment["TEAMRUN_PI_TOOLS_TOKEN"] ?? null, sharedServers: this.environment["TEAMRUN_PI_SHARED_SERVERS"] ?? null,
      ...Object.keys(this.auth()).length === 0 ? {} : { credentials: Object.keys(this.auth()) } });
    const session = args.indexOf("--session");
    this.sessionFile = args.includes("--no-session") ? null : session >= 0 ? args[session + 1] ?? String.empty : this.newSession([]);
    if (!args.includes("--no-extensions"))
      this.available = [...FakePi.MODELS, FakePi.EXTENSION_MODEL];
    const settings = this.settings();
    this.model = this.available.find(t => t["provider"] === settings["defaultProvider"] && t["id"] === settings["defaultModel"]) ?? this.model;
    if (Object.isString(settings["defaultThinkingLevel"]))
      this.thinkingLevel = settings["defaultThinkingLevel"];
    if (this.environment["TEAMRUN_FAKE_PI_DEFAULT"] === "none")
      this.model = {};
    if (this.environment["TEAMRUN_FAKE_PI_DEFAULT"] === "unknown")
      this.model = { id: "unknown", provider: "unknown", api: "unknown" };
    this.program.input.setEncoding("utf8");
    this.program.input.on("data", (chunk: string) => this.receive(chunk));
    this.program.input.on("end", () => {
      this.refusing?.("Agent is busy");
      if (this.environment["TEAMRUN_FAKE_PI_STAY"] === "1")
        this.program.stay();
      else
        this.program.exit(0);
    });
  }

  private receive(chunk: string): void {
    this.buffer += chunk;
    let index = this.buffer.indexOf("\n");
    while (index >= 0 && !this.program.hasExited) {
      const line = this.buffer.slice(0, index);
      this.buffer = this.buffer.slice(index + 1);
      this.handle(JSON.parse(line) as Json);
      index = this.buffer.indexOf("\n");
    }
  }

  private handle(command: Json): void {
    this.record(command);
    const id = command["id"];
    const type = String(command["type"]);
    const answer = (data?: unknown): void => this.write({ id, type: "response", command: type, success: true, ...Object.isUndefined(data) ? {} : { data } });
    const refuse = (error: string): void => this.write({ id, type: "response", command: type, success: false, error });
    switch (type) {
      case "extension_ui_response":
        this.approval?.(command["confirmed"] === true);
        this.dialogs = this.dialogs.filter(t => t !== command["id"]);
        if (this.scenario === "dialogs" && this.dialogs.length === 0)
          this.write({ type: "agent_settled", aborted: false });
        return;
      case "get_available_models":
        answer({ models: this.environment["TEAMRUN_FAKE_PI_MODELS"] === "none" ? [] : this.environment["TEAMRUN_FAKE_PI_MODELS"] === "extended" ? this.available : FakePi.MODELS });
        return;
      case "get_commands":
        answer({ commands: this.environment["TEAMRUN_FAKE_PI_COMMANDS"] === "none" ? [] : FakePi.COMMANDS });
        return;
      case "get_state":
        if (this.scenario === "no-state") {
          refuse("Not ready");
          return;
        }
        if (this.environment["TEAMRUN_FAKE_PI_STATE"] === "exit") {
          this.program.exit(3);
          return;
        }
        if (this.environment["TEAMRUN_FAKE_PI_STATE"] === "hold" && !existsSync(join(this.sessions, "state-held.txt"))) {
          writeFileSync(join(this.sessions, "state-held.txt"), String(this.program.processId));
          const released = setInterval(() => {
            const isReleased = existsSync(join(this.sessions, "state-released.txt"));
            if (!isReleased && !this.program.hasExited)
              return;
            clearInterval(released);
            if (isReleased)
              this.answerState(answer);
          }, 10);
          return;
        }
        this.answerState(answer);
        return;
      case "set_model": {
        const model = this.available.find(t => t["provider"] === command["provider"] && t["id"] === command["modelId"]);
        if (Object.isUndefined(model))
          refuse(`Model not found: ${String(command["provider"])}/${String(command["modelId"])}`);
        else {
          this.model = model;
          answer(model);
        }
        return;
      }
      case "set_thinking_level":
        this.thinkingLevel = String(command["level"]);
        answer();
        return;
      case "compact":
        this.write({ type: "compaction_start", reason: "manual" });
        if (this.scenario === "compact-fails") {
          this.write({ type: "compaction_end", reason: "manual", aborted: false, willRetry: false, errorMessage: "Nothing to compact" });
          refuse("Nothing to compact");
        }
        else if (this.scenario === "compact-held")
          this.compacting = refuse;
        else if (this.scenario !== "compact-silent") {
          this.write({ type: "compaction_end", reason: "manual", result: { summary: "Summary" }, aborted: false, willRetry: false });
          answer({ summary: "Summary", firstKeptEntryId: "entry-1", tokensBefore: 1000, estimatedTokensAfter: 100 });
        }
        return;
      case "get_session_stats":
        if (this.scenario === "no-stats")
          refuse("No stats");
        else
          answer(this.scenario === "no-context" ? { tokens: {} } : { tokens: {}, cost: 1, contextUsage: { tokens: 60000, contextWindow: 200000, percent: 30 } });
        return;
      case "get_fork_messages":
        if (this.scenario === "no-entries")
          refuse("No entries");
        else
          answer({ messages: this.entries().map(t => ({ entryId: t, text: `Prompt ${t}` })) });
        return;
      case "fork": {
        const entries = this.entries();
        if (this.scenario === "fork-cancelled") {
          answer({ cancelled: true });
          return;
        }
        this.sessionFile = this.newSession(entries.slice(0, entries.indexOf(String(command["entryId"]))));
        answer({ text: "Prompt", cancelled: false });
        return;
      }
      case "clone":
        this.sessionFile = this.newSession(this.entries());
        answer({ cancelled: false });
        return;
      case "abort":
        if (this.scenario !== "deaf")
          answer();
        if (this.scenario === "refuse-at-abort") {
          this.refusing?.("Agent is busy");
          this.refusing = null;
        }
        if (!Object.isNull(this.compacting)) {
          this.write({ type: "compaction_end", reason: "manual", aborted: true, willRetry: false });
          this.compacting("Compaction cancelled");
          this.compacting = null;
        }
        if (this.holding) {
          this.holding = false;
          this.write({ type: "agent_settled", aborted: true });
        }
        return;
      case "prompt":
        this.prompt(command, answer, refuse);
        return;
      case "steer":
        if (!this.holding) {
          refuse("No turn is running");
          return;
        }
        if (command["message"] === "Answer never") {
          this.program.exit(0);
          return;
        }
        answer();
        this.holding = false;
        this.write({ type: "message_start", message: { role: "user", content: command["message"] } });
        this.write({ type: "message_start", message: { role: "assistant", content: [] } });
        this.reply(command);
        this.write({ type: "agent_settled", aborted: false });
        return;
      case "never":
        return;
      case "refuse-silently":
        this.write({ id, type: "response", command: type, success: false });
        return;
      default:
        refuse(`Unknown command: ${type}`);
    }
  }

  private prompt(command: Json, answer: (data?: unknown) => void, refuse: (error: string) => void): void {
    if (this.scenario === "silent-prompt")
      return;
    if (["refuse-at-abort", "refuse-at-end"].includes(this.scenario)) {
      this.refusing = refuse;
      return;
    }
    if (this.scenario === "refuse-prompt") {
      refuse("Agent is busy");
      return;
    }
    if (!Object.isNull(this.sessionFile) && this.scenario !== "handled")
      writeFileSync(resolve(this.program.directory, this.sessionFile), JSON.stringify([...this.entries(), `entry-${String(this.entries().length + 1)}`]));
    answer({ disposition: this.scenario === "handled" ? "handled" : "started" });
    if (this.scenario === "handled")
      return;
    this.write({ type: "agent_start" });
    this.write({ type: "message_start", message: { role: "user", content: command["message"] } });
    this.write({ type: "message_end", message: { role: "user", content: command["message"] } });
    this.write({ type: "message_start", message: { role: "assistant", content: [] } });
    switch (this.scenario) {
      case "hold-working":
        this.write({ type: "message_update", usage: {}, assistantMessageEvent: { type: "text_delta", contentIndex: 1, delta: "Working" } });
        this.holding = true;
        return;
      case "hold":
      case "deaf":
        this.holding = true;
        return;
      case "flood":
        this.program.write("x".repeat(16 * 1024 * 1024 + 1));
        this.holding = true;
        return;
      case "exit":
        this.program.writeError("Pi crashed");
        this.program.exit(3);
        return;
      case "approval":
      case "approval-held":
      case "approved-tool":
        this.ask();
        return;
      case "deep":
        this.program.write(`{"type":"tool_execution_start","toolCallId":"deep","toolName":"deep","args":${"{\"a\":".repeat(99)}{}${"}".repeat(99)}}\n`);
        break;
      case "extras":
        this.extras();
        break;
      case "dialogs":
        this.askDialogs();
        return;
      case "error":
        this.write({ type: "message_end", message: { role: "assistant", stopReason: "error", errorMessage: "The provider failed." } });
        break;
      default:
        this.reply(command);
    }
    this.write({ type: "agent_settled", aborted: false });
  }

  private answerState(answer: (data?: unknown) => void): void {
    answer({ ...Object.keys(this.model).length === 0 ? {} : { model: this.model, thinkingLevel: this.thinkingLevel },
      sessionId: `session-${String(this.program.processId)}`, ...Object.isNull(this.sessionFile) ? {} : { sessionFile: this.sessionFile } });
  }

  private reply(command: Json): void {
    const images = Array.isArray(command["images"]) ? command["images"].length : 0;
    this.write({ type: "message_update", usage: {}, assistantMessageEvent: { type: "thinking_delta", contentIndex: 0, delta: "Thinking" } });
    this.write({ type: "message_update", usage: {}, assistantMessageEvent: { type: "text_delta", contentIndex: 1, delta: "Hello" } });
    this.write({ type: "message_update", usage: {}, assistantMessageEvent: { type: "text_delta", contentIndex: 1, delta: images > 0 ? ` with ${String(images)} image` : " there" } });
    this.write({ type: "message_end", message: { role: "assistant", stopReason: this.scenario === "length" ? "length" : "stop",
      usage: { input: 100, output: 20, cacheRead: 30, cacheWrite: 5, totalTokens: 155,
      cost: { input: 0.1, output: 0.2, total: 0.3 } } } });
  }

  private ask(): void {
    const call = this.scenario === "approved-tool" ? { toolName: "mcp__teamrun__teamrun_list_chats", input: {} } : { toolName: "bash", input: { command: "rm -rf build" } };
    this.write({ type: "extension_ui_request", id: "ui-1", method: "confirm", title: "teamrun-approval", message: JSON.stringify(call) });
    if (this.scenario === "approval-held") {
      this.holding = true;
      return;
    }
    this.approval = confirmed => {
      this.approval = null;
      this.write({ type: "tool_execution_start", toolCallId: "call-1", toolName: call.toolName, args: call.input });
      this.write({ type: "tool_execution_end", toolCallId: "call-1", toolName: call.toolName, isError: !confirmed,
        result: { content: [{ type: "text", text: confirmed ? "removed" : "The person refused this tool in TeamRun." }] } });
      this.write({ type: "agent_settled", aborted: false });
    };
  }

  private askDialogs(): void {
    this.dialogs = ["d-1", "d-2", "d-3", "d-4"];
    this.write({ type: "extension_ui_request", id: "d-1", method: "select", title: "Which target?", options: ["staging", "production"], timeout: 60000 });
    this.write({ type: "extension_ui_request", id: "d-2", method: "confirm", title: "Deploy now?", message: "It restarts the server." });
    this.write({ type: "extension_ui_request", id: "d-3", method: "input", title: "Release name?", placeholder: "v1" });
    this.write({ type: "extension_ui_request", id: "d-4", method: "editor", title: "Release notes", prefill: "" });
  }

  private extras(): void {
    this.program.write("not json\n\n");
    this.write({ type: "response", command: "parse", success: false, error: "Failed to parse command" });
    this.program.write(`${JSON.stringify({ type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: "one two" } })}\r\n`);
    this.write({ type: "extension_ui_request", id: "ui-2", method: "select", title: "Pick", options: ["A", "B"] });
    this.write({ type: "extension_ui_request", id: "ui-3", method: "notify", message: "Heads up" });
    this.write({ type: "extension_ui_request", id: "ui-4", method: "setStatus", statusKey: "x", statusText: "y" });
    this.write({ type: "extension_ui_request", id: "ui-5", method: "confirm", title: "teamrun-approval", message: "{" });
    this.write({ type: "tool_execution_start", toolCallId: "call-2", toolName: "edit", args: { path: "a.ts" } });
    this.write({ type: "tool_execution_end", toolCallId: "call-2", toolName: "edit", result: { content: [{ type: "image" }, { type: "text", text: "edited" }] } });
    this.write({ type: "tool_execution_start", toolCallId: "call-3", toolName: "read", args: ["odd"] });
    this.write({ type: "tool_execution_end", toolCallId: "call-3", toolName: "read", result: "plain" });
    this.write({ type: "compaction_end", reason: "threshold", result: { summary: "S" }, aborted: false, willRetry: false });
    this.write({ type: "compaction_end", reason: "threshold", aborted: false, willRetry: false, errorMessage: "too large" });
    this.write({ type: "auto_retry_start", attempt: 1, maxAttempts: 3, delayMs: 10, errorMessage: "529 overloaded" });
    this.write({ type: "extension_error", extensionPath: "/x.ts", event: "tool_call", error: "boom" });
    this.write({ type: "message_end", message: { role: "assistant", stopReason: "stop", usage: { input: 1, output: 2, cost: null } } });
    this.write({ type: "message_end", message: { role: "assistant", stopReason: "stop" } });
    this.write({ type: "queue_update", steering: [], followUp: [] });
  }

  private entries(): string[] {
    const file = Object.isNull(this.sessionFile) ? null : resolve(this.program.directory, this.sessionFile);
    return !Object.isNull(file) && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as string[] : [];
  }

  private auth(): Json {
    const folder = this.environment["PI_CODING_AGENT_DIR"];
    const file = Object.isUndefined(folder) ? null : join(folder, "auth.json");
    return !Object.isNull(file) && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Json : {};
  }

  private keyOf(provider: string): string | null {
    const entry = this.auth()[provider] as Json | undefined;
    const key = entry?.["key"];
    if (!Object.isString(key) || !key.startsWith("!"))
      return null;
    if (!this.program.hasOwnProcess)
      throw new Error("A fake Pi inside the tests' process would block the server of the key it asks for. Use PiTestHost.withProcesses.");
    try {
      const shell = process.platform === "win32" ? "C:\\Program Files\\Git\\bin\\bash.exe" : undefined;
      return execSync(key.slice(1), { encoding: "utf8", shell, cwd: this.program.directory, env: this.environment, stdio: ["ignore", "pipe", "ignore"] }).trim();
    }
    catch {
      return null;
    }
  }

  private settings(): Json {
    const folder = this.environment["PI_CODING_AGENT_DIR"];
    const file = Object.isUndefined(folder) ? null : join(folder, "settings.json");
    try {
      return !Object.isNull(file) && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Json : {};
    }
    catch {
      return {};
    }
  }

  private newSession(entries: readonly string[]): string {
    const file = join(this.sessions, `session-${String(Date.now())}-${String(Math.random()).slice(2)}.jsonl`);
    writeFileSync(file, JSON.stringify(entries));
    return file;
  }

  private write(record: Json): void {
    this.program.write(`${JSON.stringify(record)}\n`);
  }

  private record(entry: Json): void {
    if (!Object.isUndefined(this.log))
      appendFileSync(this.log, `${JSON.stringify(entry)}\n`);
  }
}

if (resolve(process.argv[1] ?? String.empty) === fileURLToPath(import.meta.url))
  new FakePi(FakeProgram.ofProcess()).run();
