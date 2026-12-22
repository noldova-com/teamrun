/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { StoredKeyRecord } from "./stored-key-record.fixture.js";

export class StoredKeyRecords {
  public static readonly KEYS: string = "hunter \"2\"\r";
  public static readonly TEXT: string = "hunter \"2\"";
  private static readonly TIME: string = "2026-12-01T00:00:00.000Z";
  private static readonly TOOL: string = "mcp__teamrun__terminal_write";
  private static readonly QUESTION: string = "Allow the teamrun MCP server to run tool \"terminal_write\"?";

  private static readonly ROUTER: JsonObject = { "x.ai/tool": { version: 1, name: "use_tool", kind: "use_tool", namespace: "grok_build", label: "Use Tool", read_only: false },
    "x.ai/requestingSessionId": "grok-session" };

  public static readonly changedSteps: ReadonlyMap<string, StoredKeyRecord> = new Map([
    ["an ACP agent's direct call", new StoredKeyRecord(t => StoredKeyRecords.acpStep({ kind: "other" }, StoredKeyRecords.input(t), StoredKeyRecords.input(t)))],
    ["an ACP agent's call that names the server in its metadata", new StoredKeyRecord(t => StoredKeyRecords.acpStep(
      { _meta: { "gemini-cli": { mcp: { server_name: "teamrun", tool_name: "terminal_write" } } } }, StoredKeyRecords.input(t), StoredKeyRecords.input(t)))],
    ["Grok's routed call", new StoredKeyRecord(t => StoredKeyRecords.acpStep({ title: "use_tool" },
      { tool_name: "teamrun__terminal_write", tool_input: StoredKeyRecords.input(t), variant: "UseTool" }, StoredKeyRecords.input(t)))],
    ["Antigravity's wrapped call", new StoredKeyRecord(t => StoredKeyRecords.acpStep({ name: "call_mcp_tool", title: "Used terminal_write" },
      { ServerName: "teamrun", ToolName: "terminal_write", Arguments: StoredKeyRecords.input(t) }, StoredKeyRecords.input(t)))],
    ["Antigravity's wrapped call with its copy", new StoredKeyRecord(t => StoredKeyRecords.acpStep({ name: "call_mcp_tool", args: StoredKeyRecords.wrapped(t) },
      StoredKeyRecords.wrapped(t), StoredKeyRecords.input(t)))],
    ["Pi's call", new StoredKeyRecord(t => StoredKeyRecords.step("terminal_write",
      { tool: StoredKeyRecords.TOOL, input: StoredKeyRecords.input(t), toolUseId: "u", output: "Sent the keys to t1.", isError: false, title: "Used terminal_write" }))],
    ["a local model's call", new StoredKeyRecord(t => StoredKeyRecords.localStep(StoredKeyRecords.input(t)), "local")],
    ["a call with a field too many", new StoredKeyRecord(t => StoredKeyRecords.localStep({ ...StoredKeyRecords.input(t), extra: 1 }), "local")],
    ["a command step of Claude Code", new StoredKeyRecord(t => StoredKeyRecords.commandStep(StoredKeyRecords.shown(t)))],
    ["a command step of Codex", new StoredKeyRecord(t => StoredKeyRecords.commandStep(StoredKeyRecords.shown(t), { server: "teamrun" }))]
  ]);

  public static readonly leftSteps: ReadonlyMap<string, StoredKeyRecord> = new Map([
    ["another server's tool of the same name", new StoredKeyRecord(t => StoredKeyRecords.step("terminal_write",
      { tool: "mcp__other__terminal_write", input: StoredKeyRecords.input(t), toolUseId: "u" }))],
    ["another server's tool with the same fields", new StoredKeyRecord(t => StoredKeyRecords.step("send", { tool: "mcp__other__send", input: StoredKeyRecords.input(t), toolUseId: "u" }))],
    ["another server's tool through Antigravity", new StoredKeyRecord(t => StoredKeyRecords.step("Used terminal_write",
      { toolCallId: "u", name: "call_mcp_tool", rawInput: { ServerName: "other", ToolName: "terminal_write", Arguments: StoredKeyRecords.input(t) } }))],
    ["an ACP call without a title", new StoredKeyRecord(t => StoredKeyRecords.step("Tool", { toolCallId: "u", rawInput: StoredKeyRecords.input(t) }))],
    ["an ACP call without TeamRun's mark", new StoredKeyRecord(t => StoredKeyRecords.step("teamrun_terminal_write", { toolCallId: "u", rawInput: StoredKeyRecords.input(t) }))],
    ["an ACP call whose copies differ", new StoredKeyRecord(t => StoredKeyRecords.acpStep({}, StoredKeyRecords.input(t), StoredKeyRecords.input("other keys")))],
    ["an ACP call whose served copy differs", new StoredKeyRecord(t => StoredKeyRecords.step("terminal_write", { toolCallId: "u", rawInput: StoredKeyRecords.input(t),
      tool: StoredKeyRecords.TOOL, input: StoredKeyRecords.input(t), servedTool: "terminal_write", servedInput: StoredKeyRecords.input("other keys") }))],
    ["Antigravity's wrapped call whose copy differs", new StoredKeyRecord(t => StoredKeyRecords.acpStep({ name: "call_mcp_tool", args: StoredKeyRecords.wrapped("other keys") },
      StoredKeyRecords.wrapped(t), StoredKeyRecords.input(t)))],
    ["an ACP call without an id", new StoredKeyRecord(t => StoredKeyRecords.step("terminal_write", { rawInput: StoredKeyRecords.input(t),
      tool: StoredKeyRecords.TOOL, input: StoredKeyRecords.input(t), servedTool: "terminal_write", servedInput: StoredKeyRecords.input(t) }))],
    ["an ACP call whose input is written as text", new StoredKeyRecord(t => StoredKeyRecords.acpStep({}, JSON.stringify(StoredKeyRecords.input(t)), JSON.stringify(StoredKeyRecords.input(t))))],
    ["a written input that spells keys with an escape", new StoredKeyRecord(() => StoredKeyRecords.step("Tool",
      { toolCallId: "u", rawInput: "{\"terminal_id\":\"t1\",\"k\\u0065ys\":\"hunter\"}" }))],
    ["a written input within Grok's that spells keys with an escape", new StoredKeyRecord(() => StoredKeyRecords.step("use_tool",
      { toolCallId: "u", rawInput: { tool_name: "teamrun__terminal_write", tool_input: "{\"terminal_id\":\"t1\",\"k\\u0065ys\":\"hunter\"}" } }))],
    ["a whole call of Grok's written as text", new StoredKeyRecord(t => StoredKeyRecords.step("use_tool",
      { toolCallId: "u", rawInput: JSON.stringify({ tool_name: "teamrun__terminal_write", tool_input: { terminal_id: "t1", key: t } }) }))],
    ["Grok's call with its input in a file", new StoredKeyRecord(t => StoredKeyRecords.acpStep({},
      { tool_name: "teamrun__terminal_write", tool_input: StoredKeyRecords.input(t), tool_input_file: "/tmp/input.json" }, StoredKeyRecords.input(t)))],
    ["a call of Pi's MCP adapter", new StoredKeyRecord(t => StoredKeyRecords.step("mcp",
      { tool: "mcp", input: { server: "teamrun", tool: "terminal_write", args: JSON.stringify(StoredKeyRecords.input(t)) }, toolUseId: "u" }))],
    ["a call of Pi's MCP adapter with other fields", new StoredKeyRecord(t => StoredKeyRecords.step("mcp",
      { tool: "mcp", input: { server: "teamrun", tool: "terminal_write", args: JSON.stringify({ terminal_id: "t1", key: t }) }, toolUseId: "u" }))],
    ["a tool that an extension adds to Pi", new StoredKeyRecord(t => StoredKeyRecords.localStep(StoredKeyRecords.input(t)), "pi")],
    ["a local model's call in a reply whose provider isn't known", new StoredKeyRecord(t => StoredKeyRecords.localStep(StoredKeyRecords.input(t)))],
    ["a sub-agent's call in a local model's reply", new StoredKeyRecord(t => ({ ...StoredKeyRecords.localStep(StoredKeyRecords.input(t)), sequence: 1, parentSequence: 0 }), "local")],
    ["a local model's call without a title", new StoredKeyRecord(t => StoredKeyRecords.step("terminal_write",
      { tool: "terminal_write", input: StoredKeyRecords.input(t), toolUseId: "u" }), "local")],
    ["keys in a list", new StoredKeyRecord(t => StoredKeyRecords.localStep({ terminal_id: "t1", keys: [t] }), "local")],
    ["keys that are a number", new StoredKeyRecord(() => StoredKeyRecords.localStep({ terminal_id: "t1", keys: 123456 }), "local")],
    ["keys under another name", new StoredKeyRecord(t => StoredKeyRecords.localStep({ terminal_id: "t1", key: t }), "local")],
    ["keys without a terminal", new StoredKeyRecord(t => StoredKeyRecords.localStep({ keys: t }), "local")],
    ["an input cut short", new StoredKeyRecord(t => StoredKeyRecords.localStep(JSON.stringify(StoredKeyRecords.input(t)).slice(0, 40)), "local")],
    ["an input that is a list", new StoredKeyRecord(t => StoredKeyRecords.localStep([t]), "local")],
    ["a command step whose command isn't JSON's", new StoredKeyRecord(() => StoredKeyRecords.commandStep("C:\\work"))],
    ["a command step whose text starts otherwise", new StoredKeyRecord(t => ({ ...StoredKeyRecords.commandStep(StoredKeyRecords.shown(t)), text: "Sent keys" }))],
    ["a command step without a text for its command", new StoredKeyRecord(() => StoredKeyRecords.commandStep(12))],
    ["a command step that isn't of kind Command", new StoredKeyRecord(t => ({ ...StoredKeyRecords.commandStep(StoredKeyRecords.shown(t)), kind: "Note" }))],
    ["a command step of another server", new StoredKeyRecord(t => StoredKeyRecords.commandStep(StoredKeyRecords.shown(t), { server: "other" }))],
    ["a command step without the terminal's fields", new StoredKeyRecord(t => StoredKeyRecords.step("$ keys",
      { toolUseId: "u", tool: "terminal_write", command: StoredKeyRecords.shown(t), terminalId: "t1" }))],
    ["a command step that also has an input", new StoredKeyRecord(t => StoredKeyRecords.commandStep(StoredKeyRecords.shown(t), { toolUseId: "u", input: null }))],
    ["a call that names the server beside the tool", new StoredKeyRecord(t => StoredKeyRecords.step("terminal_write",
      { server: "teamrun", tool: "terminal_write", arguments: StoredKeyRecords.input(t) }))]
  ]);

  public static readonly partlyChangedSteps: ReadonlyMap<string, StoredKeyRecord> = new Map([
    ["a command step whose output repeats the keys", new StoredKeyRecord(t => StoredKeyRecords.commandStep(StoredKeyRecords.shown(t), { toolUseId: "u" }, StoredKeyRecords.TEXT))],
    ["an output that repeats the keys", new StoredKeyRecord(t => StoredKeyRecords.localStep(StoredKeyRecords.input(t), `$ ${StoredKeyRecords.TEXT}\nok`), "local")],
    ["an output that repeats the keys as JSON", new StoredKeyRecord(t => StoredKeyRecords.localStep(StoredKeyRecords.input(t), JSON.stringify([StoredKeyRecords.TEXT])), "local")],
    ["an explanation that repeats the keys", new StoredKeyRecord(t => StoredKeyRecords.localStep(
      { ...StoredKeyRecords.input(t), explanation: `Send ${StoredKeyRecords.TEXT}` }), "local")],
    ["metadata with other keys", new StoredKeyRecord(t => StoredKeyRecords.acpStep({ _meta: { call: { keys: "swordfish" } } }, StoredKeyRecords.input(t), StoredKeyRecords.input(t)))]
  ]);

  public static readonly cleanSteps: ReadonlyMap<string, StoredKeyRecord> = new Map([
    ["page text", new StoredKeyRecord(() => StoredKeyRecords.step("Type", { tool: "mcp__teamrun__browser_type", input: { tab: "t", reference: "e1", text: "hunter", submit: true } }))],
    ["computer text", new StoredKeyRecord(() => StoredKeyRecords.step("Type", { tool: "mcp__teamrun__computer_type", input: { summary: "Fill", text: "hunter" } }))],
    ["computer keys", new StoredKeyRecord(() => StoredKeyRecords.step("Press", { tool: "mcp__teamrun__computer_key", input: { summary: "Copy", keys: "cmd+c" } }))],
    ["a command that names the tool", new StoredKeyRecord(() => StoredKeyRecords.step("Bash", { tool: "Bash", input: { command: "grep terminal_write notes.md" } }))],
    ["a terminal that was read", new StoredKeyRecord(() => StoredKeyRecords.step("terminal_read", { tool: "mcp__teamrun__terminal_read", input: { terminal_id: "t1", max_chars: 10 } }))],
    ["only Enter", new StoredKeyRecord(() => StoredKeyRecords.localStep(StoredKeyRecords.input("\r")), "local")],
    ["a call without its input", new StoredKeyRecord(() => StoredKeyRecords.step("terminal_write",
      { toolCallId: "u", title: "terminal_write", tool: StoredKeyRecords.TOOL, input: null, servedTool: "terminal_write" }))],
    ["a marked call without what the agent sent", new StoredKeyRecord(() => StoredKeyRecords.step("terminal_write", { toolCallId: "u",
      tool: StoredKeyRecords.TOOL, input: StoredKeyRecords.input("\r"), servedTool: "terminal_write", servedInput: StoredKeyRecords.input("\r") }))],
    ["an input that a new step hid whole", new StoredKeyRecord(() => StoredKeyRecords.step("terminal_write",
      { tool: "terminal_write", input: "Hidden, because TeamRun can't tell what it types." }))],
    ["a call with only its terminal", new StoredKeyRecord(() => StoredKeyRecords.localStep({ terminal_id: "t1", explanation: "To go on", key: "" }), "local")],
    ["an output that is JSON", new StoredKeyRecord(() => StoredKeyRecords.step("Bash", { tool: "Bash", input: { command: "cat" }, output: "{\"keys\":\"a\"} [1" }))],
    ["a command step without keys", new StoredKeyRecord(() => StoredKeyRecords.commandStep("terminal_write"))],
    ["a command step with hidden keys", new StoredKeyRecord(() => StoredKeyRecords.commandStep("••••••••"))],
    ["a command step with only Enter", new StoredKeyRecord(() => StoredKeyRecords.commandStep("\\r"))],
    ["a command that was run", new StoredKeyRecord(() => StoredKeyRecords.step("$ ls", { tool: "terminal_run", command: "ls", terminalId: "t1" }))],
    ["no payload", new StoredKeyRecord(() => StoredKeyRecords.step("terminal_write", null))]
  ]);

  public static readonly changedRequests: ReadonlyMap<string, StoredKeyRecord> = new Map([
    ["Terminal's request", new StoredKeyRecord(t => StoredKeyRecords.terminalRequest(t, { servedTool: "terminal_write", servedInput: StoredKeyRecords.input(t) }))],
    ["Terminal's request without its call", new StoredKeyRecord(t => StoredKeyRecords.terminalRequest(t, {}))],
    ["Claude Code's or Pi's request", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", StoredKeyRecords.TOOL, { tool: StoredKeyRecords.TOOL, input: StoredKeyRecords.input(t) }))],
    ["Codex's request", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", "elicitation",
      { server: "teamrun", message: StoredKeyRecords.QUESTION, tool: null, arguments: StoredKeyRecords.input(t) }))],
    ["an ACP agent's request that names the tool", new StoredKeyRecord(t => StoredKeyRecords.acpRequest({ title: "teamrun-terminal_write", rawInput: StoredKeyRecords.input(t) }))],
    ["Grok's routed request", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t, {}))],
    ["Grok's routed request titled by its router", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t, { title: "use_tool" }))],
    ["Antigravity's wrapped request", new StoredKeyRecord(t => StoredKeyRecords.wrappedRequest(t, {}))]
  ]);

  public static readonly leftRequests: ReadonlyMap<string, StoredKeyRecord> = new Map([
    ["Terminal's request with two entries for keys", new StoredKeyRecord(t => StoredKeyRecords.terminalRequest(t, {}, [{ label: "Keys", kind: "Code", value: t }]))],
    ["Terminal's request with a second entry for keys that isn't code", new StoredKeyRecord(t => StoredKeyRecords.terminalRequest(t, {}, [{ label: "Keys", kind: "Text", value: "other" }]))],
    ["Terminal's request with a first entry for keys that isn't code", new StoredKeyRecord(t => StoredKeyRecords.request("Permission", "write", { module: "terminal", subject: null,
      risk: "High", details: [{ label: "Keys", kind: "Text", value: "other" }, { label: "Keys", kind: "Code", value: t }] }))],
    ["Terminal's request whose keys aren't code", new StoredKeyRecord(t => StoredKeyRecords.request("Permission", "write",
      { module: "terminal", subject: null, risk: "High", details: [{ label: "Keys", kind: "Text", value: t }] }))],
    ["Terminal's request for another call", new StoredKeyRecord(t => StoredKeyRecords.terminalRequest(t, { servedTool: "terminal_run", servedInput: { terminal_id: "t1", command: "ls" } }))],
    ["Terminal's request with keys in a list", new StoredKeyRecord(t => StoredKeyRecords.terminalRequest("\r", { servedTool: "terminal_write", servedInput: { terminal_id: "t1", keys: [t] } }))],
    ["another module's request with keys", new StoredKeyRecord(t => StoredKeyRecords.request("Permission", "write",
      { module: "keyboard", subject: null, risk: "High", details: [{ label: "Keys", kind: "Code", value: t }] }))],
    ["a request without a list of details", new StoredKeyRecord(t => StoredKeyRecords.request("Permission", "write", { module: "terminal", details: { label: "Keys", value: t } }))],
    ["a request whose kind and tool differ", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", StoredKeyRecords.TOOL, { tool: "mcp__other__send", input: StoredKeyRecords.input(t) }))],
    ["a local request or an extension's in Pi", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", "terminal_write", { tool: "terminal_write", input: StoredKeyRecords.input(t) }))],
    ["Codex's request in other words", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", "elicitation",
      { server: "teamrun", message: "Run terminal_write?", tool: null, arguments: StoredKeyRecords.input(t) }))],
    ["Codex's request for another server's tool", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", "elicitation",
      { server: "other", message: "Allow the other MCP server to run tool \"terminal_write\"?", tool: null, arguments: { terminal_id: "t1", key: t } }))],
    ["an ACP request that names another server", new StoredKeyRecord(t => StoredKeyRecords.acpRequest({ title: "teamrun-terminal_write", rawInput: StoredKeyRecords.input(t),
      _meta: { "gemini-cli": { mcp: { server_name: "other", tool_name: "terminal_write" } } } }))],
    ["an ACP request for another server's tool", new StoredKeyRecord(t => StoredKeyRecords.wrappedRequest(t,
      { args: { ...StoredKeyRecords.wrapped(t), ServerName: "other" }, rawInput: { ...StoredKeyRecords.wrapped(t), ServerName: "other" } }))],
    ["a wrapped request for another tool", new StoredKeyRecord(t => StoredKeyRecords.wrappedRequest(t,
      { args: { ...StoredKeyRecords.wrapped(t), ToolName: "echo" }, rawInput: { ...StoredKeyRecords.wrapped(t), ToolName: "echo" } }))],
    ["a wrapped request with another title", new StoredKeyRecord(t => StoredKeyRecords.wrappedRequest(t, { title: "MCP Tool echo" }))],
    ["a wrapped request without a title", new StoredKeyRecord(t => StoredKeyRecords.acpRequest(
      { name: "call_mcp_tool", args: StoredKeyRecords.wrapped(t), rawInput: StoredKeyRecords.wrapped(t) }))],
    ["a wrapped request without its copy", new StoredKeyRecord(t => StoredKeyRecords.acpRequest(
      { name: "call_mcp_tool", title: "MCP Tool terminal_write", rawInput: StoredKeyRecords.wrapped(t) }))],
    ["an ACP request routed to another server's tool", new StoredKeyRecord(t => StoredKeyRecords.acpRequest({ title: "teamrun__terminal_write",
      rawInput: { ...StoredKeyRecords.input(t), tool_name: "other__terminal_write" } }))],
    ["a routed request whose metadata names another server", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t,
      { _meta: { "gemini-cli": { mcp: { server_name: "other", tool_name: "terminal_write" } } } }))],
    ["a routed request that names another server beside Grok's router", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t,
      { _meta: { ...StoredKeyRecords.ROUTER, "gemini-cli": { mcp: { server_name: "other", tool_name: "terminal_write" } } } }))],
    ["a routed request without Grok's metadata", new StoredKeyRecord(t => StoredKeyRecords.acpRequest(
      { title: "use_tool", rawInput: { tool_name: "teamrun__terminal_write", tool_input: StoredKeyRecords.input(t) } }))],
    ["a routed request of another router", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t, { _meta: { "x.ai/tool": { name: "dispatch" } } }))],
    ["a routed request whose metadata names no tool", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t, { _meta: { "x.ai/requestingSessionId": "s" } }))],
    ["a routed request with another title", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t, { title: "other__terminal_write" }))],
    ["a routed request with a name", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t, { name: "dispatch" }))],
    ["a routed request with a field too many", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t,
      { rawInput: { tool_name: "teamrun__terminal_write", tool_input: StoredKeyRecords.input(t), server: "other" } }))],
    ["a routed request with keys in a list", new StoredKeyRecord(t => StoredKeyRecords.routedRequest(t,
      { rawInput: { tool_name: "teamrun__terminal_write", tool_input: { terminal_id: "t1", keys: [t] } } }))],
    ["a wrapped request with metadata", new StoredKeyRecord(t => StoredKeyRecords.wrappedRequest(t, {
      _meta: { "gemini-cli": { mcp: { server_name: "other", tool_name: "terminal_write" } } } }))],
    ["a wrapped request with a field too many", new StoredKeyRecord(t => StoredKeyRecords.wrappedRequest(t,
      { args: { ...StoredKeyRecords.wrapped(t), server: "other" }, rawInput: { ...StoredKeyRecords.wrapped(t), server: "other" } }))],
    ["a wrapped request whose copy differs", new StoredKeyRecord(t => StoredKeyRecords.wrappedRequest(t, { args: StoredKeyRecords.wrapped("other keys") }))],
    ["an ACP request without a title", new StoredKeyRecord(t => StoredKeyRecords.acpRequest({ rawInput: StoredKeyRecords.input(t) }))],
    ["an ACP request written as text", new StoredKeyRecord(t => StoredKeyRecords.acpRequest({ title: "teamrun-terminal_write", rawInput: JSON.stringify(StoredKeyRecords.input(t)) }))],
    ["an ACP request without a session", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", "other", { toolCall: { title: "teamrun-terminal_write", rawInput: StoredKeyRecords.input(t) } }))],
    ["an ACP request whose call has no id", new StoredKeyRecord(t => StoredKeyRecords.request("Tool", "other",
      { sessionId: "s", toolCall: { title: "teamrun-terminal_write", rawInput: StoredKeyRecords.input(t) }, options: [] }))]
  ]);

  public static readonly cleanRequests: ReadonlyMap<string, StoredKeyRecord> = new Map([
    ["a request without a payload", new StoredKeyRecord(() => StoredKeyRecords.request("Tool", "Bash", null))],
    ["a request for a command", new StoredKeyRecord(() => StoredKeyRecords.request("Command", "Bash", { tool: "Bash", input: { command: "ls" } }))],
    ["an ACP request without an input", new StoredKeyRecord(() => StoredKeyRecords.acpRequest({ title: "teamrun-terminal_write" }))],
    ["a page's request", new StoredKeyRecord(() => StoredKeyRecords.request("Permission", "type",
      { module: "browser", subject: null, risk: "High", details: [{ label: "Text", kind: "Code", value: "hunter" }] }))],
    ["Terminal's request for a command", new StoredKeyRecord(() => StoredKeyRecords.request("Permission", "run",
      { module: "terminal", subject: null, risk: "High", details: [{ label: "Command", kind: "Code", value: "npm test" }] }))],
    ["Terminal's request with its keys hidden", new StoredKeyRecord(() => StoredKeyRecords.request("Permission", "write",
      { module: "terminal", subject: null, risk: "High", details: ["Terminal", { label: "Keys", kind: "Secret", value: null }] }))]
  ]);

  public static named(records: ReadonlyMap<string, StoredKeyRecord>, name: string): StoredKeyRecord {
    const record = records.get(name);
    if (Object.isUndefined(record))
      throw new Error(`No stored record is named "${name}".`);
    return record;
  }

  public static input(keys: string): JsonObject {
    return { terminal_id: "t1", keys, explanation: "To go on" };
  }

  public static step(text: string, payload: JsonValue, sequence: number = 0): JsonObject {
    return { sequence, kind: "Note", text, payload, createdAt: StoredKeyRecords.TIME };
  }

  private static commandStep(command: JsonValue, call: JsonObject = { toolUseId: "u" }, output: string = "The keys were sent."): JsonObject {
    return { ...StoredKeyRecords.step(`$ ${String(command)}\n${output}`, { ...call, tool: "terminal_write", command, terminalId: "t1", terminalTitle: "zsh",
      exitCode: null, status: "completed", title: "Sent keys to zsh" }), kind: "Command" };
  }

  private static shown(keys: string): string {
    return JSON.stringify(keys).slice(1, -1);
  }

  private static localStep(input: JsonValue, output: string = "Sent the keys to t1."): JsonObject {
    return StoredKeyRecords.step("terminal_write", { tool: "terminal_write", input, toolUseId: "u", title: "Used terminal_write", output, isError: false });
  }

  private static acpStep(fields: JsonObject, rawInput: JsonValue, input: JsonValue): JsonObject {
    return StoredKeyRecords.step("terminal_write", { toolCallId: "u", status: "completed", ...fields, rawInput, content: [{ type: "content", content: { type: "text", text: "Sent" } }],
      files: [], tool: StoredKeyRecords.TOOL, input, servedTool: "terminal_write", servedInput: input });
  }

  private static request(kind: string, nativeKind: string, payload: JsonValue): JsonObject {
    return { id: "a1", messageId: "m1", kind, nativeKind, summary: "Send keys to a terminal", payload, options: [{ id: "allow", label: "Allow", outcome: "Approved", scope: "Once" }],
      status: "Approved", decision: "allow", createdAt: StoredKeyRecords.TIME, decidedAt: StoredKeyRecords.TIME };
  }

  private static terminalRequest(keys: string, call: JsonObject, more: readonly JsonObject[] = []): JsonObject {
    return StoredKeyRecords.request("Permission", "write", { module: "terminal", subject: "s", risk: "High",
      details: [{ label: "Terminal", kind: "Text", value: "Build" }, { label: "Keys", kind: "Code", value: keys }, { label: "Why", kind: "AgentText", value: "To go on" }, ...more], ...call });
  }

  private static wrapped(keys: string): JsonObject {
    return { Arguments: StoredKeyRecords.input(keys), ServerName: "teamrun", ToolName: "terminal_write" };
  }

  private static wrappedRequest(keys: string, call: JsonObject): JsonObject {
    return StoredKeyRecords.acpRequest({ kind: "execute", name: "call_mcp_tool", title: "MCP Tool terminal_write", args: StoredKeyRecords.wrapped(keys),
      rawInput: StoredKeyRecords.wrapped(keys), ...call });
  }

  private static routedRequest(keys: string, call: JsonObject): JsonObject {
    return StoredKeyRecords.acpRequest({ kind: "other", title: "teamrun__terminal_write", _meta: StoredKeyRecords.ROUTER,
      rawInput: { variant: "UseTool", tool_name: "teamrun__terminal_write", tool_input: StoredKeyRecords.input(keys) }, ...call });
  }

  private static acpRequest(call: JsonObject): JsonObject {
    return StoredKeyRecords.request("Tool", "other", { sessionId: "s", toolCall: { toolCallId: "u", ...call }, options: [{ optionId: "once", name: "Allow", kind: "allow_once" }] });
  }
}
