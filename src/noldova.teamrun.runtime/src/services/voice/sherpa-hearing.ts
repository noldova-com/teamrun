/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISherpa } from "../../interfaces/voice/i-sherpa.js";
import type { ISherpaRecognizer } from "../../interfaces/voice/i-sherpa-recognizer.js";
import type { IVoiceHearing } from "../../interfaces/voice/i-voice-hearing.js";
import type { VoiceFolder } from "./voice-folder.js";
import { VoiceResources } from "./voice-resources.js";

export class SherpaHearing implements IVoiceHearing {
  private readonly sherpa: ISherpa;
  private readonly folder: VoiceFolder;
  private ear: Promise<ISherpaRecognizer> | null = null;

  public constructor(sherpa: ISherpa, folder: VoiceFolder) {
    this.sherpa = sherpa;
    this.folder = folder;
  }

  public async hearAsync(samples: Float32Array): Promise<string> {
    const ear = await this.earAsync();
    const stream = ear.createStream();
    stream.acceptWaveform({ samples, sampleRate: VoiceResources.hearRate });
    return (await ear.decodeAsync(stream)).text;
  }

  private earAsync(): Promise<ISherpaRecognizer> {
    return this.ear ??= this.openAsync().catch((error: unknown) => {
      this.ear = null;
      throw error;
    });
  }

  private openAsync(): Promise<ISherpaRecognizer> {
    return this.sherpa.OfflineRecognizer.createAsync({
      featConfig: { sampleRate: VoiceResources.hearRate, featureDim: VoiceResources.hearFeatures },
      modelConfig: {
        transducer: { encoder: this.folder.hearing("encoder.int8.onnx"), decoder: this.folder.hearing("decoder.int8.onnx"), joiner: this.folder.hearing("joiner.int8.onnx") },
        tokens: this.folder.hearing("tokens.txt"), modelType: "nemo_transducer", numThreads: VoiceResources.threads, provider: "cpu"
      }
    });
  }
}
