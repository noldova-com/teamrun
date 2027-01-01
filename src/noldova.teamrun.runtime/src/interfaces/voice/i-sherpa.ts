/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface ISherpaWave {
  readonly samples: Float32Array;
  readonly sampleRate: number;
}

export interface ISherpaStream {
  acceptWaveform(wave: ISherpaWave): void;
}

export interface ISherpaHeard {
  readonly text: string;
}

export interface ISherpaRecognizer {
  createStream(): ISherpaStream;
  decodeAsync(stream: ISherpaStream): Promise<ISherpaHeard>;
}

export interface ISherpaSpeaker {
  generateAsync(request: { readonly text: string; readonly enableExternalBuffer: boolean; readonly generationConfig: object;
    readonly onProgress: (progress: { readonly samples: Float32Array }) => number }): Promise<ISherpaWave>;
}

export interface ISherpa {
  readonly OfflineRecognizer: { createAsync(config: object): Promise<ISherpaRecognizer> };
  readonly OfflineTts: { createAsync(config: object): Promise<ISherpaSpeaker> };
  readonly GenerationConfig: new (config: object) => object;
  readWave(file: string, enableExternalBuffer: boolean): ISherpaWave;
}
