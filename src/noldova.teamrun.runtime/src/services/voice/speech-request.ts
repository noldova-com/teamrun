/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonReader } from "@noldova/context.json";

import { VoiceEngineMessage } from "../../enums/voice-engine-message.js";
import { VoiceAnswerException } from "../../exceptions/voice-answer.exception.js";
import type { ISpeechListener } from "../../interfaces/voice/i-speech-listener.js";
import type { IVoiceRequest } from "../../interfaces/voice/i-voice-request.js";
import type { VoiceRequests } from "./voice-requests.js";
import { VoiceResources } from "./voice-resources.js";
import { VoiceSound } from "./voice-sound.js";

export class SpeechRequest implements IVoiceRequest {
  private readonly requests: VoiceRequests;
  private readonly listener: ISpeechListener;
  private asked: number = 0;
  private said: number = 0;
  private isEnding: boolean = false;
  private isOver: boolean = false;

  public readonly id: string;

  public constructor(requests: VoiceRequests, listener: ISpeechListener) {
    this.requests = requests;
    this.listener = listener;
    this.id = requests.createId();
  }

  public say(text: string): void {
    if (this.isOver || this.isEnding)
      return;
    if (text.length > VoiceResources.textMost)
      throw new ArgumentException(VoiceResources.formatTextTooLong(VoiceResources.textMost), VoiceResources.textKey);
    this.requests.send(this, VoiceEngineMessage.Say, { [VoiceResources.indexKey]: this.asked++, [VoiceResources.textKey]: text });
    this.requests.awaitSpoken(this);
  }

  public end(): void {
    if (this.isOver || this.isEnding)
      return;
    this.isEnding = true;
    this.requests.send(this, VoiceEngineMessage.SayEnd);
    this.requests.awaitSpoken(this);
  }

  public stop(): void {
    this.close();
    this.requests.stop(this, VoiceEngineMessage.SayStop);
  }

  public take(message: JsonReader): void {
    switch (message.readString(VoiceResources.typeKey)) {
      case VoiceEngineMessage.Sound: {
        const index = message.readInteger(VoiceResources.indexKey);
        const sound = message.readString(VoiceResources.soundKey);
        const isEnd = message.readBoolean(VoiceResources.endKey);
        if (index !== this.said || index >= this.asked || !VoiceSound.isSound(sound))
          throw new VoiceAnswerException();
        this.requests.answerSpoken(this, isEnd);
        if (isEnd)
          this.said++;
        this.requests.notify(() => this.listener.said(index, sound));
        break;
      }
      case VoiceEngineMessage.Said: {
        if (!this.isEnding || this.said < this.asked)
          throw new VoiceAnswerException();
        this.requests.answerSpoken(this, true);
        this.requests.close(this);
        this.close();
        this.requests.notify(() => this.listener.ended());
        break;
      }
      case VoiceEngineMessage.Failed: {
        if (this.said >= this.asked)
          throw new VoiceAnswerException();
        this.requests.requireSpoken(this);
        this.stop();
        this.fail(VoiceResources.requestFailed);
        break;
      }
      default:
        throw new VoiceAnswerException();
    }
  }

  public fail(reason: string): void {
    this.requests.notify(() => this.listener.failed(reason));
  }

  public close(): void {
    this.isOver = true;
  }
}
