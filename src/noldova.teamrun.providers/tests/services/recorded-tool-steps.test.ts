/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { JsonReader, type JsonObject } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { TurnDetail } from "@noldova/teamrun.core";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ClaudeTurn, CodexItemReader, DeltaStream, TerminalToolReader } from "@noldova/teamrun.providers";

import { FakeClaudeQuery } from "../fixtures/fake-claude-query.fixture.js";
import { RecordingTurnListener } from "../fixtures/recording-turn-listener.fixture.js";
import { SdkMessages } from "../fixtures/sdk-messages.fixture.js";
import { TurnFeed } from "../fixtures/turn-feed.fixture.js";

@TestClass
export class RecordedToolStepsTests {
  private static readonly recording: string = readFileSync(join(process.cwd(), "src/noldova.teamrun.window/tests/fixtures/recorded-tool-steps.json"), "utf8");
  private static readonly inputs: Readonly<Record<string, JsonObject>> = {
    terminal_run: { terminal_id: "t1", command: "npm test" },
    terminal_write: { terminal_id: "t1", keys: "y\r" },
    browser_type: { reference: "e1", text: "Ada" },
    computer_type: { text: "Ada", summary: "Types the name" },
    computer_batch: { actions: [{ action: "type", text: "Ada" }], summary: "Types the name" }
  };
  private static readonly hidden: ReadonlyMap<string, JsonObject> = new Map<string, JsonObject>([
    ["browser_type", { reference: "e1", text: "••••••••" }],
    ["computer_type", { text: "••••••••", summary: "Types the name" }],
    ["computer_batch", { actions: [{ action: "type", text: "••••••••" }], summary: "Types the name" }]
  ]);
  private static readonly terminalReports: Readonly<Record<string, JsonObject>> = {
    terminal_run: { terminal_id: "t1", name: "Tools", shell_name: "Bash", status: "Exited", exit_code: 0, output: "ok\n" },
    terminal_write: { terminal_id: "t1", name: "Tools", shell_name: "Bash" }
  };

  @TestMethod
  public async storesTheStepsOfEveryToolAsTheWindowsSpecsReadThemFromClaudeCode(): Promise<void> {
    for (const tool of RecordedToolStepsTests.tools()) {
      const own = TerminalToolReader.isStepTool(tool) ? tool : "own";

      Assert.areEqual(RecordedToolStepsTests.recorded("Claude Code", own, tool), await RecordedToolStepsTests.claudeAsync(`mcp__teamrun__${tool}`, tool));
      Assert.areEqual(RecordedToolStepsTests.recorded("Claude Code", "foreign", tool),
        await RecordedToolStepsTests.claudeAsync(`mcp__other__${tool}`, "other"));
    }
  }

  @TestMethod
  public storesTheStepsOfEveryToolAsTheWindowsSpecsReadThemFromCodex(): void {
    for (const tool of RecordedToolStepsTests.tools()) {
      const own = TerminalToolReader.isStepTool(tool) ? tool : "own";

      Assert.areEqual(RecordedToolStepsTests.recorded("Codex", own, tool), RecordedToolStepsTests.codex("teamrun", tool));
      Assert.areEqual(RecordedToolStepsTests.recorded("Codex", "foreign", tool), RecordedToolStepsTests.codex("other", tool));
    }
  }

  private static tools(): readonly string[] {
    const manifest = JsonReader.parse(readFileSync(fileURLToPath(import.meta.resolve("@noldova/teamrun/module.json")), "utf8"));
    return [...manifest.readObject("contributes").readStringArray("tools"), ...ProtocolResources.terminalTools, ...ProtocolResources.computerUseTools,
      ...ProtocolResources.browserTools, ...ProtocolResources.gitTools];
  }

  private static recorded(provider: string, step: string, tool: string): string {
    const steps = JsonReader.parse(RecordedToolStepsTests.recording.replaceAll("{tool}", tool)).readObject(provider).readObjectArray(step);
    const recorded = JSON.stringify(steps.map(t => t.toJson()));
    const hidden = step === "own" ? RecordedToolStepsTests.hidden.get(tool) : undefined;
    return Object.isUndefined(hidden) ? recorded : recorded.replaceAll("{}", JSON.stringify(hidden));
  }

  private static shown(details: readonly (TurnDetail | null)[]): string {
    return JSON.stringify(details.flatMap(t => Object.isNull(t) ? [] : [{ kind: t.kind, payload: t.payload }]));
  }

  private static async claudeAsync(name: string, tool: string): Promise<string> {
    const listener = new RecordingTurnListener();
    const result = SdkMessages.user("22222222-2222-2222-2222-222222222222", [SdkMessages.toolResult("tu-1", "Done.", false)]);
    result.tool_use_result = { content: [{ type: "text", text: "Done." }], structuredContent: RecordedToolStepsTests.terminalReports[tool] };
    await TurnFeed.consume(new ClaudeTurn(listener, null, new DeltaStream(listener, 1)), new FakeClaudeQuery([
      SdkMessages.init("s-1", "none", null, []),
      SdkMessages.assistant("11111111-1111-1111-1111-111111111111",
        [SdkMessages.toolUse("tu-1", name, RecordedToolStepsTests.inputs[tool] ?? {})], "claude-opus-5"),
      result,
      SdkMessages.success("s-1", "")
    ]));
    const stored = new Map(listener.details.map(t => [t.providerItemId, t]));
    return RecordedToolStepsTests.shown([...stored.values()]);
  }

  private static codex(server: string, tool: string): string {
    const isOwn = server === ProtocolResources.mcpServerName;
    return RecordedToolStepsTests.shown([new CodexItemReader().readCompleted(JsonReader.fromValue({
      id: "m1", type: "mcpToolCall", server, tool, status: "completed", error: null,
      arguments: isOwn ? RecordedToolStepsTests.inputs[tool] ?? {} : {},
      result: { content: [{ type: "text", text: "Done." }], structuredContent: isOwn ? RecordedToolStepsTests.terminalReports[tool] ?? null : null }
    }))]);
  }
}
