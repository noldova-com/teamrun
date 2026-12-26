/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomUUID, type UUID } from "node:crypto";

import type { SDKAssistantMessage, SDKPartialAssistantMessage, SDKUserMessage, SDKUserMessageReplay } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";
import { type ITimer, type ITurnListener, Resources as CoreResources, SteerOutcome, type TurnSteer } from "@noldova/teamrun.core";
import { SteerHold } from "@noldova/teamrun.protocol";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import { ClaudeMainTool } from "../../models/claude-main-tool.js";
import type { ClaudeMessageState } from "../../models/claude-message-state.js";
import { ClaudeSteerFlight } from "../../models/claude-steer-flight.js";
import { ClaudeVersion } from "../../models/claude-version.js";
import { Resources } from "../../resources.js";
import { Deadline } from "../deadline.js";
import { ClaudePrompt } from "./claude-prompt.js";

export class ClaudeSteering {
  private readonly send: (message: SDKUserMessage) => void;
  private readonly timer: ITimer;
  private readonly requestTimeout: number;
  private readonly tools: Map<string, ClaudeMainTool> = new Map();
  private readonly settling: Deadline;
  private readonly reading: Deadline;
  private query: IClaudeQuery | null = null;
  private listener: ITurnListener | null = null;
  private flight: ClaudeSteerFlight | null = null;
  private told: SteerHold | null | undefined = undefined;
  private asks: number = 0;
  private isSupported: boolean = false;
  private isWriting: boolean = false;
  private isSettled: boolean = false;
  private isResting: boolean = false;
  private isStopped: boolean = false;

  public constructor(send: (message: SDKUserMessage) => void, timer: ITimer, requestTimeout: number) {
    this.send = send;
    this.timer = timer;
    this.requestTimeout = requestTimeout;
    this.settling = new Deadline(timer, Resources.claudeSteerSettleTime, () => {
      this.isSettled = true;
      this.update();
    });
    this.reading = new Deadline(timer, Resources.claudeSteerReadLimit, () => {
      this.isResting = true;
      this.update();
    });
  }

  private get hold(): SteerHold | null {
    if (!this.isSupported)
      return SteerHold.ReplyEnd;
    if (this.asks > 0)
      return SteerHold.Question;
    return this.isStopped || this.isWriting || this.isResting || this.tools.size === 0 ? SteerHold.Tool : null;
  }

  private get canMove(): boolean {
    return this.tools.size > 0 && [...this.tools.values()].every(t => t.isReported || (t.movesUnreported && this.isSettled));
  }

  public noteVersion(version: string): void {
    this.isSupported = ClaudeVersion.isAtLeast(version, Resources.claudeSteeringVersion);
    this.update();
  }

  public follow(listener: ITurnListener, query: IClaudeQuery): void {
    if (this.listener === listener)
      return;
    this.release(this.listener);
    this.listener = listener;
    this.query = query;
    this.isStopped = false;
    this.update();
  }

  public release(listener: ITurnListener | null): void {
    if (Object.isNull(listener) || this.listener !== listener)
      return;
    this.clear();
    this.listener = null;
    this.told = undefined;
    listener.onSteerable?.(null);
    if (!Object.isNull(this.flight))
      void this.recallAsync(this.flight);
  }

  public noteFrame(message: SDKAssistantMessage | SDKPartialAssistantMessage | SDKUserMessage | SDKUserMessageReplay): void {
    if (message.type === Resources.streamEventType) {
      if (message.event.type === Resources.messageStartEventType)
        this.isWriting = true;
      else if (message.event.type === Resources.messageStopEventType)
        this.isWriting = false;
      else
        return;
    }
    else if (message.type === Resources.assistantMessageType)
      for (const block of message.message.content) {
        if (block.type === Resources.toolUseBlockType)
          this.start(block.id, block.name);
      }
    else if (!Object.isString(message.message.content))
      for (const block of message.message.content)
        if (block.type === Resources.toolResultBlockType)
          this.tools.delete(block.tool_use_id);
    this.update();
  }

  public noteReported(toolUseId: string | undefined): void {
    const tool = Object.isUndefined(toolUseId) ? undefined : this.tools.get(toolUseId);
    if (Object.isUndefined(tool))
      return;
    tool.isReported = true;
    this.isResting = false;
    this.update();
  }

  public async whileAskingAsync<T>(ask: () => Promise<T>): Promise<T> {
    this.asks += 1;
    this.update();
    try {
      return await ask();
    }
    finally {
      this.asks -= 1;
      if (this.asks === 0)
        this.settle();
      this.update();
    }
  }

  public noteState(state: ClaudeMessageState | null): void {
    const flight = this.flight;
    if (Object.isNull(flight) || flight.uuid !== state?.uuid)
      return;
    if (state.isQueued) {
      flight.isQueued = true;
      this.moveCommands(flight);
    }
    else if (state.isStarted || state.isCompleted)
      this.end(flight, SteerOutcome.Accepted);
    else if (state.isDropped && flight.isReturning)
      flight.isDropped = true;
    else if (state.isDropped)
      this.end(flight, this.isStopped ? SteerOutcome.Held : SteerOutcome.Refused);
  }

  public async nextTurnAsync(): Promise<string | null> {
    this.clear();
    this.update();
    await this.takeNoteBackAsync();
    await this.flight?.returned;
    const flight = this.flight;
    if (this.isStopped || Object.isNull(flight))
      return null;
    flight.isKept = true;
    this.reading.stop();
    return flight.uuid;
  }

  public stop(): void {
    this.isStopped = true;
    this.update();
  }

  public close(): void {
    const flight = this.flight;
    this.flight = null;
    flight?.answer.reject(new InvalidOperationException(Resources.claudeSteerUnanswered));
    this.release(this.listener);
    this.settling.end();
    this.reading.end();
  }

  private start(id: string, name: string): void {
    this.tools.set(id, new ClaudeMainTool(name));
    this.isResting = false;
    this.settle();
  }

  private settle(): void {
    this.isSettled = false;
    this.settling.start();
  }

  private clear(): void {
    this.tools.clear();
    this.isWriting = false;
    this.isResting = false;
    this.isSettled = false;
    this.settling.stop();
  }

  private update(): void {
    const { hold, listener, flight } = this;
    if (!Object.isNull(listener) && hold !== this.told) {
      this.told = hold;
      if (Object.isNull(hold))
        listener.onSteerable?.(t => this.steerAsync(listener, t));
      else
        listener.onSteerable?.(null, hold);
    }
    if (!Object.isNull(flight) && flight.canReturn && (this.asks > 0 || this.isWriting || this.isResting || this.isStopped || this.movesNow(flight.steer))) {
      flight.isReturning = true;
      this.reading.stop();
      flight.returned = this.returnAsync(flight);
    }
    else if (!Object.isNull(flight))
      this.moveCommands(flight);
  }

  private moveCommands(flight: ClaudeSteerFlight): void {
    if (flight.steer.isNote || !flight.isQueued || !flight.canReturn || ![...this.tools.values()].every(t => t.isCommand && t.isReported))
      return;
    for (const id of this.tools.keys())
      if (!flight.moved.has(id)) {
        flight.moved.add(id);
        void this.query?.backgroundTasks(id).catch(() => undefined);
      }
  }

  private movesNow(steer: TurnSteer): boolean {
    return steer.isPersonsOwn && this.canMove;
  }

  private async steerAsync(listener: ITurnListener, steer: TurnSteer): Promise<boolean | SteerOutcome.Held> {
    if (CoreResources.slashCommandPattern.test(steer.text.trim()))
      return false;
    if (!steer.isNote)
      await this.takeNoteBackAsync();
    if (this.listener !== listener || !Object.isNull(this.hold) || !Object.isNull(this.flight))
      return SteerOutcome.Held;
    const uuid = randomUUID();
    let message: SDKUserMessage;
    try {
      message = ClaudeSteering.messageOf(steer, uuid);
    }
    catch {
      return false;
    }
    const flight = new ClaudeSteerFlight(steer, message, uuid, this.movesNow(steer));
    this.flight = flight;
    this.hand(flight);
    const outcome = await flight.answer.promise;
    return outcome === SteerOutcome.Held ? outcome : outcome === SteerOutcome.Accepted;
  }

  private async takeNoteBackAsync(): Promise<void> {
    const flight = this.flight;
    if (flight?.steer.isNote !== true)
      return;
    if (flight.canReturn) {
      flight.isReturning = true;
      flight.returned = this.returnAsync(flight);
    }
    await flight.returned;
  }

  private async returnAsync(flight: ClaudeSteerFlight): Promise<void> {
    const isReturned = await this.cancelAsync(flight.uuid);
    flight.isReturning = false;
    if (this.flight !== flight)
      return;
    if (!isReturned && !flight.isDropped) {
      flight.isKept = true;
      return;
    }
    if (flight.steer.isNote || !Object.isNull(this.hold)) {
      this.end(flight, SteerOutcome.Held);
      return;
    }
    flight.uuid = randomUUID();
    flight.isNow = this.movesNow(flight.steer);
    flight.isDropped = false;
    flight.isQueued = false;
    this.hand(flight);
  }

  private async recallAsync(flight: ClaudeSteerFlight): Promise<void> {
    this.reading.stop();
    flight.isReturning = true;
    const isReturned = await this.cancelAsync(flight.uuid);
    flight.isReturning = false;
    if (this.flight === flight && (isReturned || flight.isDropped))
      this.end(flight, SteerOutcome.Held);
    if (this.flight !== flight)
      return;
    await this.timer.delayAsync(Resources.claudeSteerReadLimit, new AbortController().signal);
    if (this.flight !== flight)
      return;
    this.flight = null;
    flight.answer.reject(new InvalidOperationException(Resources.claudeSteerUnanswered));
  }

  private hand(flight: ClaudeSteerFlight): void {
    this.send({ ...flight.message, uuid: flight.uuid, priority: flight.isNow ? Resources.claudeSteerNow : Resources.claudeSteerNext });
    if (!flight.isNow && !flight.steer.isNote)
      this.reading.start();
  }

  private static messageOf(steer: TurnSteer, uuid: UUID): SDKUserMessage {
    return { ...ClaudePrompt.of(steer.text, steer.attachments, uuid), ...steer.isPersonsOwn ? { origin: { kind: Resources.claudePersonOrigin } } : {} };
  }

  private async cancelAsync(uuid: string): Promise<boolean> {
    const waited = new AbortController();
    try {
      return await Promise.race([this.query?.cancelAsyncMessage?.(uuid) ?? false,
        this.timer.delayAsync(this.requestTimeout, waited.signal).then(() => false, () => false)]);
    }
    catch {
      return false;
    }
    finally {
      waited.abort();
    }
  }

  private end(flight: ClaudeSteerFlight, outcome: SteerOutcome): void {
    this.flight = null;
    this.reading.stop();
    flight.answer.resolve(outcome);
    if (Object.isNull(this.hold))
      this.told = undefined;
    this.update();
  }
}
