/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonReader } from "@noldova/context.json";
import type { Deadline } from "@noldova/teamrun.providers";

import { VoiceEngineMessage } from "../../enums/voice-engine-message.js";
import { VoiceAnswerException } from "../../exceptions/voice-answer.exception.js";
import type { IHearingListener } from "../../interfaces/voice/i-hearing-listener.js";
import type { IVoiceRequest } from "../../interfaces/voice/i-voice-request.js";
import { Understood } from "../../models/voice/understood.js";
import type { VoiceRequests } from "./voice-requests.js";
import { VoiceResources } from "./voice-resources.js";

export class DictationRequest implements IVoiceRequest {
  private readonly requests: VoiceRequests;
  private readonly listener: IHearingListener;
  private readonly wait: Deadline;
  private isEnding: boolean = false;
  private isOver: boolean = false;

  public readonly id: string;

  public constructor(requests: VoiceRequests, listener: IHearingListener) {
    this.requests = requests;
    this.listener = listener;
    this.wait = requests.createWait();
    this.id = requests.createId();
  }

  public add(sound: string): void {
    if (!this.isOver && !this.isEnding)
      this.requests.send(this, VoiceEngineMessage.Hear, { [VoiceResources.soundKey]: sound });
  }

  public end(): void {
    if (this.isOver || this.isEnding)
      return;
    this.isEnding = true;
    this.wait.start();
    this.requests.send(this, VoiceEngineMessage.HearEnd);
  }

  public take(message: JsonReader): void {
    const type = message.readString(VoiceResources.typeKey);
    if (type === VoiceEngineMessage.Failed) {
      this.requests.close(this);
      this.close();
      this.fail(VoiceResources.requestFailed);
      return;
    }
    const isEnd = type === VoiceEngineMessage.Heard && message.readBoolean(VoiceResources.endKey);
    if (type !== VoiceEngineMessage.Heard || isEnd && !this.isEnding)
      throw new VoiceAnswerException();
    const words = new Understood(message.readString(VoiceResources.certainKey), message.readString(VoiceResources.possibleKey));
    if (isEnd) {
      this.close();
      this.requests.close(this);
    } else
      this.wait.extend();
    this.requests.notify(() => this.listener.heard(words, isEnd));
  }

  public fail(reason: string): void {
    this.requests.notify(() => this.listener.failed(reason));
  }

  public close(): void {
    this.isOver = true;
    this.wait.stop();
  }
}
