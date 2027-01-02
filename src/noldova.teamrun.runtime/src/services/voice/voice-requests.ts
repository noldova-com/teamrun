/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import type { IRuntimePartContext } from "@noldova/desktop.runtime";
import type { ITimer } from "@noldova/teamrun.core";
import { Deadline } from "@noldova/teamrun.providers";

import type { VoiceEngineMessage } from "../../enums/voice-engine-message.js";
import { VoiceAnswerException } from "../../exceptions/voice-answer.exception.js";
import type { IVoiceRequest } from "../../interfaces/voice/i-voice-request.js";
import type { VoiceFolder } from "./voice-folder.js";
import { VoiceProcess } from "./voice-process.js";
import { VoiceResources } from "./voice-resources.js";

export class VoiceRequests {
  private readonly context: IRuntimePartContext;
  private readonly timer: ITimer;
  private readonly engine: VoiceProcess;
  private readonly speaking: Deadline;
  private readonly open: Map<string, IVoiceRequest> = new Map();
  private readonly closed: Set<string> = new Set();
  private spoken: readonly IVoiceRequest[] = [];
  private made: number = 0;
  private isClosed: boolean = false;

  public constructor(context: IRuntimePartContext, folder: VoiceFolder, timer: ITimer) {
    this.context = context;
    this.timer = timer;
    this.engine = new VoiceProcess(context, folder, t => this.take(t), () => this.failAll(), timer);
    this.speaking = this.createWait();
  }

  public createId(): string {
    return String(++this.made);
  }

  public createWait(): Deadline {
    return new Deadline(this.timer, VoiceResources.answerMilliseconds, () => void this.engine.stopAsync());
  }

  public send(request: IVoiceRequest, type: VoiceEngineMessage, content: JsonObject = {}): void {
    if (this.isClosed) {
      request.close();
      return;
    }
    const line = JSON.stringify({ [VoiceResources.typeKey]: type, [VoiceResources.idKey]: request.id, ...content });
    VoiceProcess.requireFits(line);
    this.open.set(request.id, request);
    this.tell(line);
  }

  public stop(request: IVoiceRequest, type: VoiceEngineMessage): void {
    if (!this.open.has(request.id))
      return;
    this.close(request);
    this.tell(JSON.stringify({ [VoiceResources.typeKey]: type, [VoiceResources.idKey]: request.id }));
  }

  public close(request: IVoiceRequest): void {
    this.open.delete(request.id);
    this.closed.add(request.id);
    const wasFirst = this.spoken[0] === request;
    this.spoken = this.spoken.filter(t => t !== request);
    if (wasFirst)
      this.waitForFirst();
  }

  public awaitSpoken(request: IVoiceRequest): void {
    if (!this.open.has(request.id))
      return;
    this.spoken = [...this.spoken, request];
    if (this.spoken.length === 1)
      this.waitForFirst();
  }

  public answerSpoken(request: IVoiceRequest, isEnd: boolean): void {
    this.requireSpoken(request);
    if (isEnd)
      this.spoken = this.spoken.slice(1);
    this.waitForFirst();
  }

  public requireSpoken(request: IVoiceRequest): void {
    if (this.spoken[0] !== request)
      throw new VoiceAnswerException();
  }

  public notify(tell: () => void): void {
    try {
      tell();
    }
    catch {
      this.context.log.write(VoiceResources.listenerFailed);
    }
  }

  public closeAsync(): Promise<void> {
    this.isClosed = true;
    return this.engine.stopAsync();
  }

  private tell(line: string): void {
    void this.engine.tellAsync(line).catch(() => undefined);
  }

  private waitForFirst(): void {
    if (this.spoken.length > 0)
      this.speaking.start();
    else
      this.speaking.stop();
  }

  private take(message: JsonReader): void {
    const id = message.readString(VoiceResources.idKey);
    const request = this.open.get(id);
    if (!Object.isUndefined(request))
      request.take(message);
    else if (!this.closed.has(id))
      throw new VoiceAnswerException();
  }

  private failAll(): void {
    const open = [...this.open.values()];
    this.open.clear();
    this.closed.clear();
    this.spoken = [];
    this.waitForFirst();
    for (const request of open)
      request.close();
    for (const request of open)
      request.fail(VoiceResources.engineEnded);
  }
}
