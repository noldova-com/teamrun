/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type ISherpa, type ISherpaSpeaker, SherpaSpeech, VoiceFolder } from "@noldova/teamrun.runtime";

@TestClass
export class SherpaSpeechTests {
  @TestMethod
  public async saysAgainWhatCameOutTooShortOrTooLongAndPassesOnlyTheLastSoundOn(): Promise<void> {
    const asked: string[] = [];
    const sounds: Float32Array[] = [];
    const tries = [{ said: new Float32Array(100).fill(0.05), length: 100 }, { said: new Float32Array(3_000), length: 30_000 }, { said: new Float32Array(3_000).fill(0.05), length: 3_000 }];
    const speech = SherpaSpeechTests.speechOf({
      generateAsync: request => {
        asked.push(`${request.text}:${JSON.stringify(request.generationConfig)}`);
        const made = tries[asked.length - 1];
        request.onProgress({ samples: made?.said ?? new Float32Array(0) });
        return Promise.resolve({ samples: new Float32Array(made?.length ?? 0), sampleRate: 24_000 });
      }
    });

    await speech.sayAsync("hi", () => true, () => true, t => sounds.push(t));

    Assert.areEqual(3, asked.length);
    Assert.isTrue(asked.every((t, i) => t.startsWith(`${" ".repeat(8)}hi:`) && t.includes(`"max_frames":15`) && t.includes(`"seed":${String(i + 1)}`)));
    Assert.areEqual("3000", sounds.map(t => t.length).join());
  }

  @TestMethod
  public async saysLongerTextAsItIsAndOnceWithMoreRoomForDigits(): Promise<void> {
    const asked: string[] = [];
    const answers: number[] = [];
    const speech = SherpaSpeechTests.speechOf({
      generateAsync: request => {
        asked.push(`${request.text}:${JSON.stringify(request.generationConfig)}`);
        answers.push(request.onProgress({ samples: new Float32Array(500).fill(0.05) }));
        return Promise.resolve({ samples: new Float32Array(12_000), sampleRate: 24_000 });
      }
    });

    await speech.sayAsync("a1 b c d e", () => true, () => true, () => undefined);

    Assert.areEqual(1, asked.length);
    Assert.isTrue(asked[0]?.startsWith("a1 b c d e:") ?? false);
    Assert.isTrue(asked[0]?.includes(`"max_frames":27`) ?? false);
    Assert.isTrue(asked[0]?.includes(`"referenceSampleRate":22050`) ?? false);
    Assert.areEqual("1", answers.join());
  }

  @TestMethod
  public async stopsWithoutSoundOnceItShouldNotGoOn(): Promise<void> {
    const answers: number[] = [];
    const sounds: Float32Array[] = [];
    let isWanted = true;
    const speech = SherpaSpeechTests.speechOf({
      generateAsync: request => {
        isWanted = false;
        answers.push(request.onProgress({ samples: new Float32Array(3_000).fill(0.05) }));
        return Promise.resolve({ samples: new Float32Array(3_000), sampleRate: 24_000 });
      }
    });

    await speech.sayAsync("hi", () => isWanted, () => false, t => sounds.push(t));
    await speech.sayAsync("hi", () => isWanted, () => false, t => sounds.push(t));

    Assert.areEqual("0", answers.join());
    Assert.areEqual(0, sounds.length);
  }

  @TestMethod
  public async loadsItsModelAndVoiceOnceAndAgainOnlyAfterLoadingFailed(): Promise<void> {
    const configs: string[] = [];
    const waves: string[] = [];
    const speech = new SherpaSpeech(SherpaSpeechTests.sherpaOf(config => {
      configs.push(JSON.stringify(config));
      return configs.length === 1 ? Promise.reject(new Error("no model")) : Promise.resolve({
        generateAsync: () => Promise.resolve({ samples: new Float32Array(3_000), sampleRate: 24_000 }) });
    }, waves), new VoiceFolder("models"));

    const refused = await Assert.throwsAsync(() => speech.sayAsync("hi", () => true, () => true, () => undefined), Error);
    await speech.sayAsync("hi", () => true, () => true, () => undefined);
    await speech.sayAsync("hi", () => true, () => true, () => undefined);

    Assert.areEqual("no model", refused.message);
    Assert.areEqual(2, configs.length);
    Assert.isTrue(configs[1]?.includes(JSON.stringify(join("models", "say", "lm_main.int8.onnx"))) ?? false);
    Assert.areEqual(join("models", "voice.wav"), waves.join());
  }

  private static speechOf(speaker: ISherpaSpeaker): SherpaSpeech {
    return new SherpaSpeech(SherpaSpeechTests.sherpaOf(() => Promise.resolve(speaker), []), new VoiceFolder("models"));
  }

  private static sherpaOf(createAsync: (config: object) => Promise<ISherpaSpeaker>, waves: string[]): ISherpa {
    return {
      OfflineRecognizer: { createAsync: () => Promise.reject(new Error("no hearing")) },
      OfflineTts: { createAsync },
      GenerationConfig: Object,
      readWave: file => {
        waves.push(file);
        return { samples: Float32Array.of(0.5), sampleRate: 22_050 };
      }
    };
  }
}
