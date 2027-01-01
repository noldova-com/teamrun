/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { ISherpa, ISherpaSpeaker, ISherpaWave } from "../../interfaces/voice/i-sherpa.js";
import type { IVoiceSpeech } from "../../interfaces/voice/i-voice-speech.js";
import { Resources } from "../../resources.js";
import { SoundCutter } from "./sound-cutter.js";
import { SoundLeveler } from "./sound-leveler.js";
import type { VoiceFolder } from "./voice-folder.js";

export class SherpaSpeech implements IVoiceSpeech {
  private readonly sherpa: ISherpa;
  private readonly folder: VoiceFolder;
  private mouth: Promise<ISherpaSpeaker> | null = null;
  private voice: ISherpaWave | null = null;

  public constructor(sherpa: ISherpa, folder: VoiceFolder) {
    this.sherpa = sherpa;
    this.folder = folder;
  }

  public async sayAsync(text: string, goesOn: () => boolean, canWait: () => boolean, onSound: (sound: Float32Array) => void): Promise<void> {
    const mouth = await this.mouthAsync();
    const voice = this.voice ??= this.sherpa.readWave(this.folder.voice, false);
    const frames = SherpaSpeech.framesOf(text);
    const configOf = (tries: number) => new this.sherpa.GenerationConfig({ speed: 1, referenceAudio: voice.samples, referenceSampleRate: voice.sampleRate,
      numSteps: Resources.voiceSaySteps, extra: { max_reference_audio_len: Resources.voiceReferenceSeconds, max_frames: frames,
        temperature: Resources.voiceSayFreedom, frames_after_eos: Resources.voiceSayFramesAfterEnd, seed: tries } });
    const words = text.split(Resources.voiceSpacePattern).length < Resources.voiceSayFewWords ? Resources.voiceSayRoom + text : text;
    const least = text.length * Resources.voiceSayLetterSamples;
    for (let tries = 1; tries <= Resources.voiceSayTries && goesOn(); tries++) {
      const leveler = new SoundLeveler(canWait, onSound);
      const cutter = new SoundCutter(Math.min(least, Resources.voiceSayAhead), t => leveler.add(t));
      const { samples } = await mouth.generateAsync({ text: words, enableExternalBuffer: false, generationConfig: configOf(tries), onProgress: progress => {
        if (goesOn())
          cutter.add(Float32Array.from(progress.samples));
        return goesOn() ? 1 : 0;
      } });
      if (goesOn() && (cutter.isBegun || tries === Resources.voiceSayTries || samples.length < (frames - 1) * Resources.voiceFrameSamples && samples.length >= least)) {
        cutter.end();
        leveler.end();
        return;
      }
    }
  }

  private mouthAsync(): Promise<ISherpaSpeaker> {
    return this.mouth ??= this.openAsync().catch((error: unknown) => {
      this.mouth = null;
      throw error;
    });
  }

  private openAsync(): Promise<ISherpaSpeaker> {
    return this.sherpa.OfflineTts.createAsync({
      model: {
        pocket: {
          lmFlow: this.folder.saying("lm_flow.int8.onnx"), lmMain: this.folder.saying("lm_main.int8.onnx"), encoder: this.folder.saying("encoder.onnx"),
          decoder: this.folder.saying("decoder.int8.onnx"), textConditioner: this.folder.saying("text_conditioner.onnx"),
          vocabJson: this.folder.saying("vocab.json"), tokenScoresJson: this.folder.saying("token_scores.json")
        },
        numThreads: Resources.voiceThreads, provider: "cpu"
      },
      maxNumSentences: 1
    });
  }

  private static framesOf(text: string): number {
    const digits = text.match(Resources.voiceDigitPattern)?.length ?? 0;
    return Resources.voiceLeastFrames + text.length * Resources.voiceLetterFrames + digits * Resources.voiceDigitFrames;
  }
}
