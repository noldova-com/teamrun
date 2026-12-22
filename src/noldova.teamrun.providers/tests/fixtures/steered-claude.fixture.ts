/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";

import type { SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import type { ContentBlockParam } from "@anthropic-ai/sdk/resources";

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { type SteerOutcome, type TurnResult, TurnSteer } from "@noldova/teamrun.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";
import type { ClaudeAdapter } from "@noldova/teamrun.providers";

import { ClaudeTestHost } from "./claude-test-host.fixture.js";
import { FakeClaudeQuery, type FakeQueryStep } from "./fake-claude-query.fixture.js";
import { MessageStateStep } from "./message-state-step.fixture.js";
import { RecordingTurnListener } from "./recording-turn-listener.fixture.js";
import { SdkMessages } from "./sdk-messages.fixture.js";
import { StampedStep } from "./stamped-step.fixture.js";
import { Wait } from "./wait.fixture.js";
import { WaitForInputStep } from "./wait-for-input-step.fixture.js";

export class SteeredClaude implements AsyncDisposable {
  public static readonly session: string = "s-steer";
  public static readonly version: string = "2.1.354";
  public static readonly open: string = "open";
  private static readonly first: "11111111-1111-1111-1111-111111111111" = "11111111-1111-1111-1111-111111111111";
  private static readonly result: "22222222-2222-2222-2222-222222222222" = "22222222-2222-2222-2222-222222222222";

  public readonly host: ClaudeTestHost = new ClaudeTestHost();
  public readonly query: FakeClaudeQuery;
  public readonly offers: (string | null)[] = [];
  public readonly stop: AbortController = new AbortController();
  public readonly adapter: ClaudeAdapter;
  public running: Promise<TurnResult> | null = null;
  private offer: ((steer: TurnSteer) => Promise<boolean | SteerOutcome.Held>) | null = null;

  public constructor(steps: readonly FakeQueryStep[]) {
    this.query = new FakeClaudeQuery(steps);
    this.host.factory.next = this.query;
    this.adapter = this.host.createAdapter();
  }

  public static begin(version: string = SteeredClaude.version): readonly FakeQueryStep[] {
    return [new WaitForInputStep(), SdkMessages.init(SteeredClaude.session, "none", null, [], version), new MessageStateStep("started")];
  }

  public static uses(tools: readonly (readonly [string, string, JsonObject?])[], inputs: readonly number[] = [0]): readonly FakeQueryStep[] {
    return [
      new StampedStep(SdkMessages.messageStart(SteeredClaude.session, SteeredClaude.first), inputs),
      new StampedStep(SdkMessages.assistant(SteeredClaude.first, tools.map(([id, name, input]) => SdkMessages.toolUse(id, name, input ?? {})), "claude-opus-5"), inputs),
      new StampedStep(SdkMessages.messageStop(SteeredClaude.session, SteeredClaude.first), inputs)
    ];
  }

  public static says(text: string, inputs: readonly number[]): readonly FakeQueryStep[] {
    return [
      new StampedStep(SdkMessages.messageStart(SteeredClaude.session, SteeredClaude.first), inputs),
      new StampedStep(SdkMessages.assistant(SteeredClaude.first, [SdkMessages.text(text)], "claude-opus-5"), inputs),
      new StampedStep(SdkMessages.messageStop(SteeredClaude.session, SteeredClaude.first), inputs)
    ];
  }

  public static ends(text: string, inputs: readonly number[], outputTokens: number | null = null): FakeQueryStep {
    const modelUsage: SDKResultMessage["modelUsage"] = Object.isNull(outputTokens) ? {} : { "claude-opus-5": { inputTokens: 100, outputTokens,
      cacheReadInputTokens: 0, cacheCreationInputTokens: 0, webSearchRequests: 0, costUSD: 0, contextWindow: 200_000, maxOutputTokens: 32_000 } };
    return new StampedStep({ ...SdkMessages.success(SteeredClaude.session, text), modelUsage }, inputs);
  }

  public static wakes(text: string): readonly FakeQueryStep[] {
    return [
      SdkMessages.messageStart(SteeredClaude.session, SteeredClaude.first),
      SdkMessages.assistant(SteeredClaude.first, [SdkMessages.text(text)], "claude-opus-5"),
      SdkMessages.messageStop(SteeredClaude.session, SteeredClaude.first),
      SdkMessages.success(SteeredClaude.session, text)
    ];
  }

  public static returns(id: string, text: string = "Moved to the background", structured?: unknown): FakeQueryStep {
    const blocks: readonly ContentBlockParam[] = [SdkMessages.toolResult(id, text)];
    return SdkMessages.user(SteeredClaude.result, blocks, null, structured);
  }

  public static reports(id: string, taskType: string = "local_bash", isBackground: boolean = false): FakeQueryStep {
    return SdkMessages.taskStarted(SteeredClaude.session, `task-${id}`, id, isBackground, "sleep 60", taskType);
  }

  public follow(listener: RecordingTurnListener): RecordingTurnListener {
    listener.defaultDecision = "allow";
    listener.onSteerable = (t, hold) => {
      this.offer = t;
      this.offers.push(Object.isNull(t) ? hold ?? null : SteeredClaude.open);
    };
    return listener;
  }

  public start(listener: RecordingTurnListener): void {
    this.running = this.adapter.runTurn(this.host.createRequest("Start"), this.follow(listener), this.stop.signal);
  }

  public offeredAsync(offer: string | null): Promise<void> {
    return Wait.until(() => this.offers.at(-1) === offer, () => `The last offer is not ${offer ?? "none"}: ${JSON.stringify(this.offers)}`);
  }

  public sentAsync(count: number): Promise<void> {
    return Wait.until(() => this.query.inputs.length >= count, () => `Claude Code got ${this.query.inputs.length} of ${count} messages.`);
  }

  public steerAsync(text: string = "And 17 + 25?", isPersonsOwn: boolean = true, attachments: readonly MessageAttachment[] = []): Promise<boolean | SteerOutcome.Held> {
    if (Object.isNull(this.offer))
      throw new Error("The reply offers no steer.");
    return this.offer(new TurnSteer(text, attachments, isPersonsOwn));
  }

  public async passAsync(milliseconds: number): Promise<void> {
    this.host.idleTimer.advance(milliseconds);
    await setImmediate();
  }

  public async endAsync(): Promise<TurnResult> {
    if (Object.isNull(this.running))
      throw new Error("No reply runs.");
    return await this.running;
  }

  public priorities(): string {
    return this.query.inputs.map(t => t.priority ?? "none").join();
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.adapter.shutdown();
    this.host[Symbol.dispose]();
  }
}
