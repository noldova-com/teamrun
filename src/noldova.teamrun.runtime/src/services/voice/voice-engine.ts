/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import { VoiceEngineMessage } from "../../enums/voice-engine-message.js";
import type { IVoiceHearing } from "../../interfaces/voice/i-voice-hearing.js";
import type { IVoiceSpeech } from "../../interfaces/voice/i-voice-speech.js";
import type { Understood } from "../../models/voice/understood.js";
import { Dictation } from "./dictation.js";
import { VoiceResources } from "./voice-resources.js";
import { VoiceSound } from "./voice-sound.js";

export class VoiceEngine {
  private readonly hearing: IVoiceHearing;
  private readonly speech: IVoiceSpeech;
  private readonly tell: (message: JsonObject) => void;
  private readonly dictations: Map<string, Dictation> = new Map();
  private readonly busy: Set<string> = new Set();
  private readonly ending: Set<string> = new Set();
  private readonly stopped: Set<string> = new Set();
  private speaking: Promise<void> = Promise.resolve();
  private isWarm: boolean = false;
  private saidUntil: number = 0;

  public constructor(hearing: IVoiceHearing, speech: IVoiceSpeech, tell: (message: JsonObject) => void) {
    this.hearing = hearing;
    this.speech = speech;
    this.tell = tell;
  }

  public take(message: JsonReader): void {
    const id = message.readString(VoiceResources.idKey);
    switch (message.readString(VoiceResources.typeKey)) {
      case VoiceEngineMessage.Hear: {
        void this.wakeAsync();
        const dictation = this.dictations.get(id) ?? new Dictation(t => this.hearing.hearAsync(t));
        this.dictations.set(id, dictation);
        dictation.add(VoiceSound.toSamples(message.readString(VoiceResources.soundKey)));
        void this.followAsync(id, dictation);
        break;
      }
      case VoiceEngineMessage.HearEnd: {
        this.ending.add(id);
        void this.followAsync(id, this.dictations.get(id) ?? new Dictation(t => this.hearing.hearAsync(t)));
        break;
      }
      case VoiceEngineMessage.Say: {
        const index = message.readInteger(VoiceResources.indexKey);
        const text = message.readString(VoiceResources.textKey);
        this.speaking = this.speaking.then(() => this.sayAsync(id, index, text)).catch((error: unknown) => this.fail(id, error));
        break;
      }
      case VoiceEngineMessage.SayEnd: {
        this.speaking = this.speaking.then(() => {
          if (!this.stopped.has(id))
            this.tell({ [VoiceResources.typeKey]: VoiceEngineMessage.Said, [VoiceResources.idKey]: id });
        });
        break;
      }
      case VoiceEngineMessage.SayStop: {
        this.stopped.add(id);
        this.saidUntil = 0;
        this.speaking = this.speaking.then(() => void this.stopped.delete(id));
        break;
      }
    }
  }

  private async followAsync(id: string, dictation: Dictation): Promise<void> {
    if (this.busy.has(id))
      return;
    this.busy.add(id);
    try {
      while (dictation.isDue && !this.ending.has(id))
        this.heard(id, await dictation.understandAsync(false), false);
      if (this.ending.delete(id)) {
        this.dictations.delete(id);
        this.heard(id, await dictation.understandAsync(true), true);
      }
    }
    catch (error) {
      this.dictations.delete(id);
      this.ending.delete(id);
      this.fail(id, error);
    }
    finally {
      this.busy.delete(id);
    }
  }

  private async wakeAsync(): Promise<void> {
    if (this.isWarm)
      return;
    this.isWarm = true;
    await this.hearing.hearAsync(new Float32Array(VoiceResources.hearRate)).catch(() => undefined);
  }

  private async sayAsync(id: string, index: number, text: string): Promise<void> {
    if (this.stopped.has(id))
      return;
    await this.speech.sayAsync(text, () => !this.stopped.has(id), () => this.saidUntil - performance.now() > VoiceResources.levelSpare, t => this.sound(id, index, t));
    if (!this.stopped.has(id))
      this.sound(id, index, new Float32Array(VoiceResources.sentenceGap));
  }

  private sound(id: string, index: number, samples: Float32Array): void {
    this.saidUntil = Math.max(this.saidUntil, performance.now()) + samples.length * VoiceResources.milliseconds / VoiceResources.sayRate;
    this.tell({ [VoiceResources.typeKey]: VoiceEngineMessage.Sound, [VoiceResources.idKey]: id, [VoiceResources.indexKey]: index,
      [VoiceResources.soundKey]: VoiceSound.fromSamples(samples) });
  }

  private heard(id: string, { certain, possible }: Understood, isEnd: boolean): void {
    this.tell({ [VoiceResources.typeKey]: VoiceEngineMessage.Heard, [VoiceResources.idKey]: id, [VoiceResources.certainKey]: certain,
      [VoiceResources.possibleKey]: possible, [VoiceResources.endKey]: isEnd });
  }

  private fail(id: string, error: unknown): void {
    this.tell({ [VoiceResources.typeKey]: VoiceEngineMessage.Failed, [VoiceResources.idKey]: id,
      [VoiceResources.textKey]: error instanceof Error ? error.message : String(error) });
  }
}
