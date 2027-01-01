/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import path from "node:path";

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import type { IRuntimePartContext } from "@noldova/desktop.runtime";
import { type ITimer, NodeTimer } from "@noldova/teamrun.core";
import { Deadline } from "@noldova/teamrun.providers";

import { VoiceEngineMessage } from "../../enums/voice-engine-message.js";
import type { IHearingListener } from "../../interfaces/voice/i-hearing-listener.js";
import type { ISpeechListener } from "../../interfaces/voice/i-speech-listener.js";
import { Understood } from "../../models/voice/understood.js";
import { VoiceFolder } from "./voice-folder.js";
import { VoiceProcess } from "./voice-process.js";
import { VoiceResources } from "./voice-resources.js";

export class VoiceService {
  private readonly engine: VoiceProcess;
  private readonly answer: Deadline;
  private readonly hearing: Map<string, IHearingListener> = new Map();
  private readonly speech: Map<string, ISpeechListener> = new Map();
  private readonly awaited: Set<string> = new Set();

  public constructor(context: IRuntimePartContext, folder: VoiceFolder, timer: ITimer = new NodeTimer()) {
    this.engine = new VoiceProcess(context, folder, t => this.take(t), () => this.failAll(), timer);
    this.answer = new Deadline(timer, VoiceResources.answerMilliseconds, () => void this.stopAsync());
  }

  public static of(context: IRuntimePartContext, isOn: boolean = VoiceResources.isOn): VoiceService | null {
    return isOn ? new VoiceService(context, new VoiceFolder(path.join(context.moduleFolder, VoiceResources.folder))) : null;
  }

  public hear(id: string, sound: string, listener: IHearingListener): void {
    VoiceService.throwIfLong(sound, VoiceResources.soundMost, VoiceResources.soundKey);
    this.hearing.set(id, listener);
    this.tell(id, VoiceEngineMessage.Hear, { [VoiceResources.soundKey]: sound });
  }

  public endHearing(id: string): void {
    if (this.hearing.has(id))
      this.awaitAnswer(id, VoiceEngineMessage.HearEnd);
  }

  public say(id: string, index: number, text: string, listener: ISpeechListener): void {
    VoiceService.throwIfLong(text, VoiceResources.textMost, VoiceResources.textKey);
    this.speech.set(id, listener);
    this.tell(id, VoiceEngineMessage.Say, { [VoiceResources.indexKey]: index, [VoiceResources.textKey]: text });
  }

  public endSaying(id: string): void {
    if (this.speech.has(id))
      this.awaitAnswer(id, VoiceEngineMessage.SayEnd);
  }

  public stopSaying(id: string): void {
    if (!this.speech.delete(id))
      return;
    this.settle(id);
    this.tell(id, VoiceEngineMessage.SayStop);
  }

  public stopAsync(): Promise<void> {
    return this.engine.stopAsync();
  }

  private awaitAnswer(id: string, type: VoiceEngineMessage): void {
    this.awaited.add(id);
    this.answer.start();
    this.tell(id, type);
  }

  private tell(id: string, type: VoiceEngineMessage, content: JsonObject = {}): void {
    void this.engine.tellAsync({ [VoiceResources.typeKey]: type, [VoiceResources.idKey]: id, ...content }).catch(() => undefined);
  }

  private take(message: JsonReader): void {
    this.answer.extend();
    const id = message.readString(VoiceResources.idKey);
    switch (message.readString(VoiceResources.typeKey)) {
      case VoiceEngineMessage.Heard: {
        const listener = this.hearing.get(id);
        const isEnd = message.readBoolean(VoiceResources.endKey);
        const words = new Understood(message.readString(VoiceResources.certainKey), message.readString(VoiceResources.possibleKey));
        if (isEnd) {
          this.hearing.delete(id);
          this.settle(id);
        }
        listener?.heard(words, isEnd);
        break;
      }
      case VoiceEngineMessage.Sound: {
        this.speech.get(id)?.said(message.readInteger(VoiceResources.indexKey), message.readString(VoiceResources.soundKey));
        break;
      }
      case VoiceEngineMessage.Said: {
        const listener = this.speech.get(id);
        this.speech.delete(id);
        this.settle(id);
        listener?.ended();
        break;
      }
      case VoiceEngineMessage.Failed: {
        this.fail(id, message.readString(VoiceResources.textKey));
        break;
      }
    }
  }

  private failAll(): void {
    for (const id of [...this.hearing.keys(), ...this.speech.keys()])
      this.fail(id, VoiceResources.engineEnded);
  }

  private fail(id: string, reason: string): void {
    const listeners = [this.hearing.get(id), this.speech.get(id)];
    this.hearing.delete(id);
    this.speech.delete(id);
    this.settle(id);
    for (const listener of listeners)
      listener?.failed(reason);
  }

  private settle(id: string): void {
    this.awaited.delete(id);
    if (this.awaited.size === 0)
      this.answer.stop();
  }

  private static throwIfLong(value: string, most: number, name: string): void {
    if (value.length > most)
      throw new ArgumentException(VoiceResources.formatTooLong(most), name);
  }
}
