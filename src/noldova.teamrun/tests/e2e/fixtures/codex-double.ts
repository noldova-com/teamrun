/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout } from "node:timers/promises";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

type Json = { [key: string]: unknown };

class DoubleTurn {
  public readonly threadId: string;
  public readonly turnId: string;

  public constructor(threadId: string, turnId: string) {
    this.threadId = threadId;
    this.turnId = turnId;
  }

  public toJson(): Json {
    return { threadId: this.threadId, turnId: this.turnId };
  }
}

interface IMcpClient {
  readonly transport: string;
  startAsync(): Promise<void>;
  requestAsync(method: string, params: Json): Promise<JsonReader>;
  stop(): void;
}

class HttpMcpClient implements IMcpClient {
  public readonly transport: string = "http";
  private readonly url: string;
  private readonly headers: Record<string, string>;
  private nextId: number = 1;

  public constructor(server: JsonReader) {
    this.url = server.readString("url");
    const headers = server.hasField("http_headers") ? server.readObject("http_headers") : JsonReader.fromValue({});
    this.headers = Object.fromEntries(Object.keys(headers.toJson()).map(t => [t, headers.readString(t)]));
  }

  public async startAsync(): Promise<void> {
    await this.requestAsync("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "codex-double", version: "1.0.0" } });
    await this.postAsync({ jsonrpc: "2.0", method: "notifications/initialized" });
  }

  public async requestAsync(method: string, params: Json): Promise<JsonReader> {
    const { status, text } = await this.postAsync({ jsonrpc: "2.0", id: this.nextId++, method, params });
    try {
      return JsonReader.parse(text);
    }
    catch (error) {
      throw new Error(`The endpoint answered ${status}: ${text}`, { cause: error });
    }
  }

  public stop(): void { }

  private postAsync(message: Json): Promise<{ status: number; text: string }> {
    return new Promise<{ status: number; text: string }>((resolve, reject) => {
      const sent = request(this.url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...this.headers } },
        response => {
          const chunks: Buffer[] = [];
          response.on("data", (chunk: Buffer) => chunks.push(chunk));
          response.on("end", () => resolve({ status: response.statusCode ?? 0, text: Buffer.concat(chunks).toString("utf8") }));
        });
      sent.on("error", reject);
      sent.end(JSON.stringify(message));
    });
  }

}

export class CodexDouble {
  public static readonly LOG_VARIABLE: string = "TEAMRUN_E2E_CODEX_LOG";
  public static readonly SCENE_VARIABLE: string = "TEAMRUN_E2E_CODEX_SCENE";
  public static readonly STATUS_HOLD_VARIABLE: string = "TEAMRUN_E2E_CODEX_STATUS_HOLD";
  public static readonly ACCOUNT_HOLD_VARIABLE: string = "TEAMRUN_E2E_CODEX_ACCOUNT_HOLD";
  public static readonly UNANSWERED_PREFIX: string = "unanswered: ";
  public static readonly RUN_PREFIX: string = "run: ";
  public static readonly CODE_PREFIX: string = "code: ";
  public static readonly REPLY_PREFIX: string = "reply: ";
  public static readonly STANDARD_ANSWER: string = "The double runs only a prompt that starts with run: or is tools.";
  private static readonly HOLD_POLL: number = 100;
  public static readonly HOLD_PREFIX: string = "hold: ";
  public static readonly FLAG_PREFIX: string = "flag: ";
  public static readonly FLAG_SEPARATOR: string = " | ";
  public static readonly TOOLS_PROMPT: string = "tools";
  public static readonly TOOLS_PREFIX: string = "tools: ";
  public static readonly BROWSER_PREFIX: string = "browser: ";
  public static readonly FORM_PREFIX: string = "form: ";
  public static readonly NAVIGATE_PREFIX: string = "navigate: ";
  public static readonly NAVIGATE_OPENED: string = "opened";
  public static readonly COMMIT_PREFIX: string = "commit: ";
  public static readonly SUGGESTION_PREFIX: string = "suggest: ";
  public static readonly SUGGESTION_SEPARATOR: string = " => ";
  public static readonly ESCAPED_MENTION: string = "\\@";
  public static readonly PAGE_PREFIX: string = "page: ";
  public static readonly EDIT_PAGE_PREFIX: string = "edit page: ";
  public static readonly RESHOW_PAGE_PREFIX: string = "show page again: ";
  public static readonly CANVAS_PREFIX: string = "canvas: ";
  public static readonly CANVAS_TITLE: string = "Checkout options";
  public static readonly SECOND_ARTBOARD: string = "Option B";
  public static readonly ARTBOARD_TITLES: readonly string[] = ["Option A", CodexDouble.SECOND_ARTBOARD];
  public static readonly ARTBOARD_WIDTH: number = 600;
  public static readonly ARTBOARD_HEIGHT: number = 400;
  public static readonly TEAMMATE_PREFIX: string = "teammate: ";
  public static readonly SUB_AGENT_PREFIX: string = "sub-agent: ";
  public static readonly SUB_AGENT_DESCRIPTION: string = "Clean the build";
  public static readonly ASK_PREFIX: string = "ask: ";
  public static readonly TEAMMATE_OPENINGS: readonly string[] = ["You are @", "New messages for @"];
  public static readonly PERSON_LINE: string = "\n\nUser: ";
  public static readonly PAGE_TITLE: string = "Onboarding options";
  public static readonly FORM_NAME: string = "Ada";
  public static readonly FORM_SENT: string = "form: sent";
  public static readonly FORM_THANKS: string = "Thanks, Ada";
  public static readonly FORM_WAIT: number = 30_000;
  public static readonly SIGN_IN_PREFIX: string = "sign in: ";
  public static readonly SIGN_IN_QUERY: string = "shoes";
  public static readonly SIGN_IN_SECRET: string = "hunter2";
  public static readonly SIGN_IN_THANKS: string = "Signed in";
  public static readonly SIGN_IN_SENT: string = "sign in: sent";
  public static readonly SIGN_IN_DENIED: string = "denied";
  public static readonly SIGN_IN_AWAY: string = "http://new-site.invalid/";
  public static readonly BROWSER_DENIED: string = "The person didn't allow it.";
  public static readonly SOURCE_STARTED: string = "started with app-server --session-source app-server";
  private static readonly STARTING: string = "terminal.starting";
  private static readonly RUN_ATTEMPTS: number = 4;
  private static readonly REFERENCE: RegExp = /\{\{(\w+)\.(\w+)\}\}/gu;
  private static readonly VERSION: string = "0.179.0";
  private static readonly HELP: string = "Usage: codex app-server [OPTIONS]\n\nOptions:\n      --session-source <SOURCE>  Session source recorded for threads this server creates\n";
  private readonly threads: Map<string, JsonReader> = new Map();
  private readonly listed: Map<string, readonly string[]> = new Map();
  private readonly held: Map<string, string> = new Map();
  private readonly asks: Map<string, (answer: JsonReader) => void> = new Map();
  private threadCounter: number = 0;
  private turnCounter: number = 0;
  private askCounter: number = 0;

  public static log(text: string): void {
    const file = process.env[CodexDouble.LOG_VARIABLE];
    if (file !== undefined)
      appendFileSync(file, `${new Date().toISOString()} ${text}\n`);
  }

  public run(): void {
    CodexDouble.log(`started with ${process.argv.slice(2).join(" ")}`);
    if (process.argv.includes("--version")) {
      process.stdout.write(`codex-cli ${CodexDouble.VERSION}\n`);
      return;
    }
    if (process.argv.includes("app-server") && process.argv.includes("--help")) {
      process.stdout.write(CodexDouble.HELP);
      return;
    }
    if (process.argv.includes("login") && process.argv.includes("status")) {
      void CodexDouble.waitAsync(CodexDouble.STATUS_HOLD_VARIABLE).then(() => process.stderr.write("Logged in using ChatGPT\n"));
      return;
    }
    if (!process.argv.includes("app-server")) {
      process.stderr.write("The Codex double only knows --version, login status and app-server.\n");
      process.exitCode = 2;
      return;
    }
    const lines = createInterface({ input: process.stdin });
    lines.on("line", line => this.handleLine(line));
    lines.on("close", () => process.exit(0));
  }

  private static async waitAsync(variable: string): Promise<void> {
    const address = process.env[variable];
    if (!Object.isUndefined(address))
      await (await fetch(address)).arrayBuffer();
  }

  private handleLine(line: string): void {
    let message: JsonReader;
    try {
      message = JsonReader.parse(line);
    }
    catch {
      return;
    }
    const id = message.hasField("id") ? message.readValue("id") : null;
    const method = message.hasField("method") ? message.readValue("method") : null;
    const params = message.hasField("params") ? message.readNullableObject("params") : null;
    if (typeof method === "string" && (typeof id === "number" || typeof id === "string"))
      this.handleRequest(id, method, params ?? JsonReader.fromValue({}));
    const asked = Object.isString(id) && Object.isNull(method) ? this.asks.get(id) : undefined;
    if (!Object.isUndefined(asked) && Object.isString(id)) {
      this.asks.delete(id);
      asked(message.hasField("result") ? message.readObject("result") : JsonReader.fromValue({}));
    }
  }

  private handleRequest(id: number | string, method: string, params: JsonReader): void {
    CodexDouble.log(`request ${method}`);
    if (CodexDouble.isUnanswered(method)) {
      CodexDouble.log(`${CodexDouble.UNANSWERED_PREFIX}${method}`);
      return;
    }
    switch (method) {
      case "initialize":
        this.respond(id, { userAgent: `codex-cli/${CodexDouble.VERSION} (double)`, codexHome: process.env["CODEX_HOME"] ?? null });
        break;
      case "account/read":
        void CodexDouble.waitAsync(CodexDouble.ACCOUNT_HOLD_VARIABLE).then(() => this.respond(id,
          this.sceneOf("account/read") ?? { account: { type: "chatgpt", email: "double@example.com", planType: "plus" } }));
        break;
      case "account/rateLimits/read":
        this.respond(id, this.sceneOf("account/rateLimits/read")
          ?? { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null });
        break;
      case "model/list":
        this.respond(id, this.sceneOf("model/list") ?? { data: [{ model: "double-model", hidden: false, displayName: "Double",
          description: "The end-to-end double", isDefault: true,
          supportedReasoningEfforts: [{ reasoningEffort: "medium" }], inputModalities: ["text", "image"] }], nextCursor: null });
        break;
      case "config/read":
        this.respond(id, { config: { model: null }, origins: {} });
        break;
      case "thread/start":
        this.handleThreadStart(id, params);
        break;
      case "thread/resume":
        this.handleThreadResume(id, params);
        break;
      case "thread/backgroundTerminals/list":
        this.respond(id, { data: [] });
        break;
      case "thread/unsubscribe":
      case "thread/archive":
        this.listed.delete(params.readString("threadId"));
        this.respond(id, {});
        break;
      case "thread/unarchive":
        this.respond(id, {});
        break;
      case "turn/interrupt":
        this.respond(id, {});
        this.endHeld(params.readString("threadId"));
        break;
      case "turn/start":
        this.handleTurnStart(id, params);
        break;
      default:
        this.fail(id, -32601, `The Codex double has no ${method}.`);
        break;
    }
  }

  private handleThreadStart(id: number | string, params: JsonReader): void {
    this.threadCounter += 1;
    const threadId = `thread-${this.threadCounter}`;
    this.threads.set(threadId, params);
    const model = params.hasField("model") ? params.readValue("model") : null;
    const isolation = params.hasField("isolatedDynamicTools") ? { isolatedDynamicTools: params.readBoolean("isolatedDynamicTools") } : {};
    this.respond(id, { thread: { id: threadId }, model: model ?? "double-model", reasoningEffort: null, serviceTier: null, ...isolation });
  }

  private handleThreadResume(id: number | string, params: JsonReader): void {
    const threadId = params.readString("threadId");
    this.threads.set(threadId, params);
    const model = params.hasField("model") ? params.readValue("model") : null;
    this.respond(id, { thread: { id: threadId }, model: model ?? "double-model", reasoningEffort: null, serviceTier: null });
  }

  private handleTurnStart(id: number | string, params: JsonReader): void {
    this.turnCounter += 1;
    const threadId = params.readString("threadId");
    const turnId = `turn-${this.turnCounter}`;
    const input = params.hasField("input") ? params.readObjectArray("input") : [];
    const prompt = CodexDouble.askedOf(input[0]?.readOptionalString("text") ?? "");
    this.respond(id, { turn: { id: turnId } });
    this.runTurnAsync(threadId, turnId, prompt).catch((error: unknown) => {
      CodexDouble.log(`turn failed: ${error instanceof Error ? error.stack : String(error)}`);
      this.notify("turn/completed", { threadId, turn: { id: turnId, status: "failed", error: { message: String(error) } } });
    });
  }

  private async runTurnAsync(threadId: string, turnId: string, prompt: string): Promise<void> {
    const turn = { threadId, turnId };
    const command = prompt.startsWith(CodexDouble.RUN_PREFIX) ? prompt.slice(CodexDouble.RUN_PREFIX.length).trim() : null;
    const scripted = this.scriptedTurnOf(prompt);
    if (scripted !== null) {
      await this.playAsync(turn, scripted);
      return;
    }
    if (prompt.trim() === CodexDouble.TOOLS_PROMPT) {
      await this.listToolsAsync(turn);
      return;
    }
    if (prompt.startsWith(CodexDouble.BROWSER_PREFIX)) {
      await this.callBrowserAsync(turn, prompt.slice(CodexDouble.BROWSER_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.SIGN_IN_PREFIX)) {
      await this.signInAsync(turn, prompt.slice(CodexDouble.SIGN_IN_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.NAVIGATE_PREFIX)) {
      await this.navigateAsync(turn, prompt.slice(CodexDouble.NAVIGATE_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.FORM_PREFIX)) {
      await this.fillFormAsync(turn, prompt.slice(CodexDouble.FORM_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.RESHOW_PAGE_PREFIX)) {
      await this.reshowPageAsync(turn, prompt.slice(CodexDouble.RESHOW_PAGE_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.CANVAS_PREFIX)) {
      await this.showCanvasAsync(turn, prompt.slice(CodexDouble.CANVAS_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.SUGGESTION_PREFIX)) {
      await this.suggestAsync(turn, prompt.slice(CodexDouble.SUGGESTION_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.PAGE_PREFIX)) {
      await this.showPageAsync(turn, prompt.slice(CodexDouble.PAGE_PREFIX.length).trim());
      return;
    }
    const edit = prompt.lastIndexOf(CodexDouble.EDIT_PAGE_PREFIX);
    if (edit !== -1) {
      await this.editPageAsync(turn, prompt.slice(edit + CodexDouble.EDIT_PAGE_PREFIX.length).split("\n")[0] ?? "");
      return;
    }
    if (prompt.startsWith(CodexDouble.TEAMMATE_PREFIX)) {
      await this.addTeammateAsync(turn, prompt.slice(CodexDouble.TEAMMATE_PREFIX.length).trim().split(" "));
      return;
    }
    if (prompt.startsWith(CodexDouble.SUB_AGENT_PREFIX)) {
      const [teammate = "", ...brief] = prompt.slice(CodexDouble.SUB_AGENT_PREFIX.length).trim().split(" ");
      await this.handToTeammateAsync(new DoubleTurn(threadId, turnId), teammate, brief.join(" "));
      return;
    }
    if (prompt.startsWith(CodexDouble.ASK_PREFIX)) {
      await this.askApprovalAsync(new DoubleTurn(threadId, turnId), prompt.slice(CodexDouble.ASK_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.COMMIT_PREFIX)) {
      await this.commitAsync(turn, prompt.slice(CodexDouble.COMMIT_PREFIX.length).trim());
      return;
    }
    if (prompt.startsWith(CodexDouble.REPLY_PREFIX)) {
      this.answer(turn, prompt.slice(CodexDouble.REPLY_PREFIX.length));
      return;
    }
    if (prompt.startsWith(CodexDouble.HOLD_PREFIX)) {
      const text = prompt.slice(CodexDouble.HOLD_PREFIX.length);
      this.notify("item/completed", { ...turn, item: { id: "progress", type: "agentMessage", text, phase: "commentary" } });
      this.held.set(threadId, turnId);
      return;
    }
    const flag = prompt.lastIndexOf(CodexDouble.FLAG_PREFIX);
    if (flag !== -1) {
      const asked = prompt.slice(flag + CodexDouble.FLAG_PREFIX.length).split("\n")[0] ?? "";
      await this.flagAsync(new DoubleTurn(threadId, turnId), asked.split(CodexDouble.FLAG_SEPARATOR));
      return;
    }
    if (prompt.startsWith(CodexDouble.CODE_PREFIX)) {
      this.answer(turn, `\`\`\`ts\n${prompt.slice(CodexDouble.CODE_PREFIX.length).trim()}\n\`\`\``);
      return;
    }
    if (command === null) {
      this.answer(turn, CodexDouble.STANDARD_ANSWER);
      return;
    }
    const client = this.connect(threadId);
    try {
      await client.startAsync();
      const opened = await this.callAsync(client, turn, "open", "terminal_open", { explanation: "The end-to-end test opens a terminal." });
      const terminalId = String(opened.readObject("structuredContent").readValue("terminal_id"));
      await this.runOnceStartedAsync(client, turn, { terminal_id: terminalId, command, explanation: "The end-to-end test runs a command.", yield_ms: 2000 });
    }
    finally {
      client.stop();
    }
    this.answer(turn, "The command is running.");
  }

  private async callBrowserAsync(turn: { threadId: string; turnId: string }, prompt: string): Promise<void> {
    const [tool = "", ...rest] = prompt.split(" ");
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      await this.callAsync(client, turn, "browser", tool, JSON.parse(rest.join(" ") || "{}")).catch(() => null);
    }
    finally {
      client.stop();
    }
    this.answer(turn, `${CodexDouble.BROWSER_PREFIX}${tool} ended.`);
  }

  private async flagAsync(turn: DoubleTurn, lines: readonly string[]): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      for (const [index, line] of lines.entries())
        await this.callAsync(client, turn.toJson(), `flag-${index}`, "teamrun_flag_for_person", { line });
    }
    finally {
      client.stop();
    }
    this.held.set(turn.threadId, turn.turnId);
  }

  private async commitAsync(turn: { threadId: string; turnId: string }, message: string): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      await this.callAsync(client, turn, "commit", "git_commit", { message });
    }
    finally {
      client.stop();
    }
    this.answer(turn, `${CodexDouble.COMMIT_PREFIX}done`);
  }

  private async suggestAsync(turn: { threadId: string; turnId: string }, flag: string): Promise<void> {
    const [line = "", answer] = flag.split(CodexDouble.SUGGESTION_SEPARATOR);
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      await this.callAsync(client, turn, "flag", "teamrun_flag_for_person", { line, ...Object.isUndefined(answer) ? {} : { suggested_answer: answer.replaceAll(CodexDouble.ESCAPED_MENTION, "@") } });
    }
    finally {
      client.stop();
    }
    this.answer(turn, `${CodexDouble.SUGGESTION_PREFIX}raised`);
  }

  private async showPageAsync(turn: { threadId: string; turnId: string }, path: string): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      const [shown, failure] = await this.callOrFailAsync(client, turn, "show", "teamrun_show_page", { path, title: CodexDouble.PAGE_TITLE });
      const page = shown === null ? null : JsonReader.parse(CodexDouble.textOf(shown));
      this.answer(turn, page === null ? `${CodexDouble.PAGE_PREFIX}${failure}`
        : `${CodexDouble.PAGE_PREFIX}v${page.readInteger("version")} made by ${page.readObject("madeBy").readString("name")}`);
    }
    finally {
      client.stop();
    }
  }

  private async showCanvasAsync(turn: { threadId: string; turnId: string }, path: string): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      const created = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, "canvas", "teamrun_canvas_create",
        { title: CodexDouble.CANVAS_TITLE })));
      const id = created.readObject("canvas").readString("id");
      let version = created.readInteger("version");
      for (const title of CodexDouble.ARTBOARD_TITLES) {
        const added = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, title, "teamrun_canvas_add_artboard",
          { canvas_id: id, base_version: version, path, title, width: CodexDouble.ARTBOARD_WIDTH, height: CodexDouble.ARTBOARD_HEIGHT })));
        version = added.readObject("canvas").readInteger("version");
      }
      this.answer(turn, `${CodexDouble.CANVAS_PREFIX}v${version}`);
    }
    finally {
      client.stop();
    }
  }

  private async reshowPageAsync(turn: { threadId: string; turnId: string }, path: string): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      const listed = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, "list", "teamrun_list_pages", {})));
      const id = listed.readObjectArray("pages")[0]?.readString("id") ?? "";
      const read = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, "read", "teamrun_read_page", { page_id: id })));
      const shown = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, "show", "teamrun_show_page",
        { path, title: CodexDouble.PAGE_TITLE, page_id: id, base_version: read.readInteger("version") })));
      this.answer(turn, `${CodexDouble.RESHOW_PAGE_PREFIX}v${shown.readInteger("version")}`);
    }
    finally {
      client.stop();
    }
  }

  private async editPageAsync(turn: { threadId: string; turnId: string }, edit: string): Promise<void> {
    const [find = "", replace = ""] = edit.split(" => ");
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      const listed = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, "list", "teamrun_list_pages", {})));
      const id = listed.readObjectArray("pages")[0]?.readString("id") ?? "";
      const read = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, "read", "teamrun_read_page", { page_id: id })));
      const edited = JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, "edit", "teamrun_edit_page",
        { page_id: id, base_version: read.readInteger("version"), edits: [{ find, replace }] })));
      this.answer(turn, `${CodexDouble.EDIT_PAGE_PREFIX}v${edited.readInteger("version")} made by ${edited.readObject("madeBy").readString("name")}, `
        + `edited by ${edited.readObject("editedBy").readString("name")}`);
    }
    finally {
      client.stop();
    }
  }

  private async addTeammateAsync(turn: { threadId: string; turnId: string }, [name = "", providerId = "", chatId = ""]: readonly string[]): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      const created = CodexDouble.textOf(await this.callAsync(client, turn, "create", "teamrun_create_teammate", { name, provider_id: providerId }));
      const teammateId = /"id":"([^"]+)"/u.exec(created)?.[1] ?? "";
      await this.callAsync(client, turn, "add", "teamrun_add_teammate_to_chat", { chat_id: chatId, teammate_id: teammateId });
      this.answer(turn, `${CodexDouble.TEAMMATE_PREFIX}${name} added`);
    }
    finally {
      client.stop();
    }
  }

  private async handToTeammateAsync(turn: DoubleTurn, teammate: string, brief: string): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      const [started, failure] = await this.callOrFailAsync(client, turn.toJson(), "start", "teamrun_start_sub_agent",
        { agent: "helper", description: CodexDouble.SUB_AGENT_DESCRIPTION, brief, teammate });
      if (Object.isNull(started)) {
        this.answer(turn, `${CodexDouble.SUB_AGENT_PREFIX}${failure}`);
        return;
      }
      for (let attempt = 1; ; attempt++) {
        const called = await this.callAsync(client, turn.toJson(), `wait-${attempt}`, "teamrun_wait_sub_agents", { seconds: 30 });
        const waited = JsonReader.parse(CodexDouble.textOf(called));
        const ended = waited.readObjectArray("ended")[0];
        if (!Object.isUndefined(ended)) {
          this.answer(turn, `${CodexDouble.SUB_AGENT_PREFIX}${ended.readNullableString("summary") ?? "no summary"}`);
          return;
        }
      }
    }
    finally {
      client.stop();
    }
  }

  private async askApprovalAsync(turn: DoubleTurn, command: string, cwd: string = process.cwd()): Promise<void> {
    this.askCounter += 1;
    const id = `double-ask-${this.askCounter}`;
    const answered = new Promise<JsonReader>(resolve => this.asks.set(id, resolve));
    this.write({ id, method: "item/commandExecution/requestApproval", params: { ...turn.toJson(), itemId: id, command, cwd, reason: null } });
    const answer = await answered;
    CodexDouble.log(`${CodexDouble.ASK_PREFIX}${JSON.stringify(answer.toJson())}`);
    this.answer(turn, `${CodexDouble.ASK_PREFIX}${answer.hasField("decision") ? JSON.stringify(answer.readValue("decision")) : "no decision"}`);
  }

  private async navigateAsync(turn: { threadId: string; turnId: string }, url: string): Promise<void> {
    const client = this.connect(turn.threadId);
    let outcome = "";
    try {
      await client.startAsync();
      const [result, failure] = await this.callOrFailAsync(client, turn, "open", "browser_navigate", { url });
      outcome = result === null ? failure : CodexDouble.NAVIGATE_OPENED;
    }
    finally {
      client.stop();
    }
    CodexDouble.log(`${CodexDouble.NAVIGATE_PREFIX}${url} ${outcome}`);
    this.answer(turn, `${CodexDouble.NAVIGATE_PREFIX}${outcome}`);
  }

  private async fillFormAsync(turn: { threadId: string; turnId: string }, url: string): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      await this.callAsync(client, turn, "open", "browser_navigate", { url });
      const page = CodexDouble.textOf(await this.callAsync(client, turn, "read", "browser_snapshot", {}));
      await this.callAsync(client, turn, "type", "browser_type", { reference: CodexDouble.referenceOf(page, "textbox", "Name"), text: CodexDouble.FORM_NAME });
      await this.callAsync(client, turn, "send", "browser_click", { reference: CodexDouble.referenceOf(page, "button", "Send") });
      await this.callAsync(client, turn, "wait", "browser_wait_for", { text: CodexDouble.FORM_THANKS, timeoutMilliseconds: CodexDouble.FORM_WAIT });
      await this.callAsync(client, turn, "check", "browser_snapshot", {});
    }
    finally {
      client.stop();
    }
    this.answer(turn, CodexDouble.FORM_SENT);
  }

  private async signInAsync(turn: { threadId: string; turnId: string }, url: string): Promise<void> {
    const client = this.connect(turn.threadId);
    try {
      await client.startAsync();
      await this.callAsync(client, turn, "open", "browser_navigate", { url });
      const page = CodexDouble.textOf(await this.callAsync(client, turn, "read", "browser_snapshot", {}));
      await this.callAfterDenialAsync(client, turn, "find", "browser_type", { reference: CodexDouble.referenceOf(page, "textbox", "Query"), text: CodexDouble.SIGN_IN_QUERY });
      await this.callAfterDenialAsync(client, turn, "search", "browser_press_key", { key: "Enter" });
      await this.callAfterDenialAsync(client, turn, "note", "browser_click", { reference: CodexDouble.referenceOf(page, "button", "Note") });
      await this.callAfterDenialAsync(client, turn, "secret", "browser_type", { reference: CodexDouble.referenceOf(page, "textbox", "Password"), text: CodexDouble.SIGN_IN_SECRET });
      await this.callAfterDenialAsync(client, turn, "signin", "browser_click", { reference: CodexDouble.referenceOf(page, "button", "Sign in") });
      await this.callAsync(client, turn, "wait", "browser_wait_for", { text: CodexDouble.SIGN_IN_THANKS, timeoutMilliseconds: CodexDouble.FORM_WAIT });
      const signedIn = CodexDouble.textOf(await this.callAsync(client, turn, "read-again", "browser_snapshot", {}));
      await this.callAfterDenialAsync(client, turn, "continue", "browser_click", { reference: CodexDouble.referenceOf(signedIn, "button", "Continue") });
      await this.callDeniedAsync(client, turn, "away", "browser_navigate", { url: CodexDouble.SIGN_IN_AWAY });
    }
    finally {
      client.stop();
    }
    this.answer(turn, CodexDouble.SIGN_IN_SENT);
  }

  private static readScene(): JsonReader | null {
    const file = process.env[CodexDouble.SCENE_VARIABLE];
    return file === undefined || file.length === 0 ? null : JsonReader.parse(readFileSync(file, "utf8"));
  }

  private static isUnanswered(method: string): boolean {
    const scene = CodexDouble.readScene();
    return scene?.hasField("unanswered") === true && scene.readStringArray("unanswered").includes(method);
  }

  private sceneOf(method: string): Json | null {
    const scene = CodexDouble.readScene();
    const answers = scene?.hasField("answers") === true ? scene.readObject("answers") : null;
    return answers?.hasField(method) === true ? answers.readObject(method).toJson() : null;
  }

  private scriptedTurnOf(prompt: string): JsonReader | null {
    const scene = CodexDouble.readScene();
    const turns = scene?.hasField("turns") === true ? scene.readObjectArray("turns") : [];
    return turns.find(t => prompt.trim().endsWith(t.readString("asked").trim())) ?? null;
  }

  private isHeld(asked: string): boolean {
    try {
      const turn = this.scriptedTurnOf(asked);
      return turn?.hasField("holds") === true && turn.readBoolean("holds");
    }
    catch {
      return true;
    }
  }

  private async playAsync(turn: { threadId: string; turnId: string }, scripted: JsonReader): Promise<void> {
    const asked = scripted.readString("asked");
    CodexDouble.log(`scene: ${asked}`);
    if (scripted.hasField("asks")) {
      await this.askApprovalAsync(new DoubleTurn(turn.threadId, turn.turnId), scripted.readString("asks"), this.folderOf(turn.threadId));
      return;
    }
    while (this.isHeld(asked))
      await setTimeout(CodexDouble.HOLD_POLL, null, { ref: false });
    for (const item of scripted.hasField("items") ? scripted.readObjectArray("items") : []) {
      const shown = item.toJson();
      if (scripted.hasField("outputParts"))
        this.streamOutput(turn, item, scripted.readInteger("outputParts"));
      else
        this.notify("item/started", { ...turn, item: { ...shown, status: "inProgress" } });
      this.notify("item/completed", { ...turn, item: shown });
    }
    const tools = scripted.hasField("tools") ? scripted.readObjectArray("tools") : [];
    const command = scripted.hasField("command") ? scripted.readString("command") : null;
    if (tools.length > 0 || command !== null) {
      const client = this.connect(turn.threadId);
      try {
        await client.startAsync();
        const kept = new Map<string, JsonReader>();
        for (const [index, tool] of tools.entries()) {
          const args = CodexDouble.resolved(tool.readObject("arguments").toJson(), kept);
          if (tool.hasField("keep"))
            kept.set(tool.readString("keep"),
              JsonReader.parse(CodexDouble.textOf(await this.callAsync(client, turn, `scene-${index}`, tool.readString("name"), args))));
          else
            await this.callOrFailAsync(client, turn, `scene-${index}`, tool.readString("name"), args);
        }
        if (command !== null) {
          const opened = await this.callAsync(client, turn, "scene-open", "terminal_open", { explanation: "Run the tests in a terminal of this chat." });
          const terminalId = String(opened.readObject("structuredContent").readValue("terminal_id"));
          await this.runOnceStartedAsync(client, turn,
            { terminal_id: terminalId, command, explanation: "Run the project's tests to see what fails.", yield_ms: 2000 });
        }
      }
      finally {
        client.stop();
      }
    }
    this.answer(turn, scripted.readString("answer"));
  }

  private streamOutput(turn: { threadId: string; turnId: string }, item: JsonReader, parts: number): void {
    if (parts < 1)
      throw new Error(`The scene's outputParts must be at least 1, not ${parts}.`);
    const output = item.readString("aggregatedOutput");
    const size = Math.ceil(output.length / parts);
    this.notify("item/started", { ...turn, item: { ...item.toJson(), status: "inProgress", aggregatedOutput: null, exitCode: null } });
    for (let start = 0; start < output.length; start += size)
      this.notify("item/commandExecution/outputDelta", { ...turn, itemId: item.readString("id"), delta: output.slice(start, start + size) });
  }

  private static askedOf(text: string): string {
    const asked = text.lastIndexOf(CodexDouble.PERSON_LINE);
    return CodexDouble.TEAMMATE_OPENINGS.some(t => text.startsWith(t)) && asked !== -1 ? text.slice(asked + CodexDouble.PERSON_LINE.length) : text;
  }

  private static resolved(args: Json, kept: ReadonlyMap<string, JsonReader>): Json {
    return JSON.parse(JSON.stringify(args).replace(CodexDouble.REFERENCE, (_, key: string, field: string) => {
      const found = kept.get(key);
      if (found === undefined)
        throw new Error(`The scene keeps no result named ${key}.`);
      return String(found.readValue(field));
    }));
  }

  private static textOf(result: JsonReader): string {
    return result.readObjectArray("content").map(t => t.hasField("text") ? t.readString("text") : "").join("\n");
  }

  private static referenceOf(snapshot: string, role: string, name: string): string {
    const line = snapshot.split("\n").find(t => t.trimStart().startsWith(`- ${role} ${JSON.stringify(name)}`));
    const reference = line?.match(/\[([^\]]+)\]$/u)?.[1];
    if (reference === undefined)
      throw new Error(`The page shows no ${role} named ${name}: ${snapshot}`);
    return reference;
  }

  private async listToolsAsync(turn: { threadId: string; turnId: string }): Promise<void> {
    const names = this.listed.get(turn.threadId) ?? await this.listServedToolsAsync(turn.threadId);
    this.listed.set(turn.threadId, names);
    CodexDouble.log(`${CodexDouble.TOOLS_PREFIX}${names.join(" ")}`);
    this.answer(turn, `${CodexDouble.TOOLS_PREFIX}${names.join(" ")}`);
  }

  private async listServedToolsAsync(threadId: string): Promise<readonly string[]> {
    const client = this.connect(threadId);
    try {
      await client.startAsync();
      const answer = await client.requestAsync("tools/list", {});
      return answer.readObject("result").readObjectArray("tools").map(t => t.readString("name")).sort();
    }
    finally {
      client.stop();
    }
  }

  private folderOf(threadId: string): string {
    const thread = this.threads.get(threadId);
    return thread?.hasField("cwd") === true ? thread.readString("cwd") : process.cwd();
  }

  private connect(threadId: string): IMcpClient {
    const thread = this.threads.get(threadId);
    const config = thread?.hasField("config") === true ? thread.readNullableObject("config") : null;
    const servers = config?.hasField("mcp_servers") === true ? config.readNullableObject("mcp_servers") : null;
    const server = servers?.hasField("teamrun") === true ? servers.readObject("teamrun") : null;
    if (server === null || !server.hasField("url"))
      throw new Error("The thread has no TeamRun MCP endpoint.");
    const client: IMcpClient = new HttpMcpClient(server);
    CodexDouble.log(`transport: ${client.transport}`);

    return client;
  }

  private endHeld(threadId: string): void {
    const turnId = this.held.get(threadId);
    if (turnId === undefined)
      return;
    this.held.delete(threadId);
    this.notify("turn/completed", { threadId, turn: { id: turnId, status: "interrupted" } });
  }

  private answer(turn: { threadId: string; turnId: string }, text: string): void {
    this.notify("item/completed", { ...turn, item: { id: "answer", type: "agentMessage", text, phase: "final_answer" } });
    this.notify("turn/completed", { threadId: turn.threadId, turn: { id: turn.turnId, status: "completed" } });
  }

  private async callAsync(client: IMcpClient, turn: Json, itemId: string, tool: string, args: Json): Promise<JsonReader> {
    const [result, failure] = await this.callOrFailAsync(client, turn, itemId, tool, args);
    if (result === null)
      throw new Error(`${tool} failed: ${failure}`);
    return result;
  }

  private async runOnceStartedAsync(client: IMcpClient, turn: Json, args: Json): Promise<void> {
    for (let attempt = 1; attempt < CodexDouble.RUN_ATTEMPTS; attempt++) {
      const [result, failure] = await this.callOrFailAsync(client, turn, `run-${attempt}`, "terminal_run", args);
      if (result !== null)
        return;
      if (!failure.includes(CodexDouble.STARTING))
        throw new Error(`terminal_run failed: ${failure}`);
    }
    await this.callAsync(client, turn, "run", "terminal_run", args);
  }

  private async callAfterDenialAsync(client: IMcpClient, turn: Json, itemId: string, tool: string, args: Json): Promise<void> {
    await this.callDeniedAsync(client, turn, itemId, tool, args);
    await this.callAsync(client, turn, `${itemId}-again`, tool, args);
  }

  private async callDeniedAsync(client: IMcpClient, turn: Json, itemId: string, tool: string, args: Json): Promise<void> {
    const [result, failure] = await this.callOrFailAsync(client, turn, itemId, tool, args);
    if (result !== null || !failure.includes(CodexDouble.BROWSER_DENIED))
      throw new Error(`${tool} wasn't denied by the person: ${failure}`);
    CodexDouble.log(`${CodexDouble.SIGN_IN_PREFIX}${itemId} ${CodexDouble.SIGN_IN_DENIED}`);
  }

  private async callOrFailAsync(client: IMcpClient, turn: Json, itemId: string, tool: string, args: Json): Promise<[JsonReader | null, string]> {
    const item = { id: itemId, type: "mcpToolCall", server: "teamrun", tool, arguments: args };
    this.notify("item/started", { ...turn, item: { ...item, status: "inProgress" } });
    const answer = await client.requestAsync("tools/call", { name: tool, arguments: args });
    const result = answer.hasField("result") ? answer.readNullableObject("result") : null;
    const failed = result === null || result.hasField("isError") && result.readValue("isError") === true;
    CodexDouble.log(`${tool}: ${JSON.stringify(answer.toJson())}`);
    this.notify("item/completed", { ...turn, item: { ...item, status: failed ? "failed" : "completed", result: result?.toJson() ?? null,
      ...answer.hasField("error") ? { error: answer.readValue("error") } : {} } });
    if (result === null)
      return [null, JSON.stringify(answer.toJson())];
    return failed ? [null, CodexDouble.textOf(result)] : [result, ""];
  }

  private respond(id: number | string, result: unknown): void {
    this.write({ id, result });
  }

  private fail(id: number | string, code: number, message: string): void {
    this.write({ id, error: { code, message } });
  }

  private notify(method: string, params: Json): void {
    this.write({ method, params });
  }

  private write(message: Json): void {
    process.stdout.write(`${JSON.stringify(message)}\n`);
  }
}

if (process.argv[1] !== undefined && join(process.argv[1]) === join(import.meta.filename))
  new CodexDouble().run();
