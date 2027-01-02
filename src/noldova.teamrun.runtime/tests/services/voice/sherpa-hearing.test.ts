/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type ISherpa, type ISherpaWave, SherpaHearing, VoiceFolder } from "@noldova/teamrun.runtime";

@TestClass
export class SherpaHearingTests {
  @TestMethod
  public async loadsItsModelOnceAndAgainOnlyAfterLoadingFailed(): Promise<void> {
    const configs: string[] = [];
    const waves: ISherpaWave[] = [];
    const sherpa: ISherpa = {
      OfflineRecognizer: {
        createAsync: config => {
          configs.push(JSON.stringify(config));
          return configs.length === 1 ? Promise.reject(new Error("no model")) : Promise.resolve({
            createStream: () => ({ acceptWaveform: t => waves.push(t) }), decodeAsync: () => Promise.resolve({ text: "hello" }) });
        }
      },
      OfflineTts: { createAsync: () => Promise.reject(new Error("no speech")) },
      GenerationConfig: Object,
      readWave: () => ({ samples: new Float32Array(0), sampleRate: 0 })
    };
    const hearing = new SherpaHearing(sherpa, new VoiceFolder("models"));

    const refused = await Assert.throwsAsync(() => hearing.hearAsync(new Float32Array(1)), Error);
    const heard = [await hearing.hearAsync(new Float32Array(2)), await hearing.hearAsync(new Float32Array(3))];

    Assert.areEqual("no model", refused.message);
    Assert.areEqual("hello,hello", heard.join());
    Assert.areEqual("2@16000,3@16000", waves.map(t => `${String(t.samples.length)}@${String(t.sampleRate)}`).join());
    Assert.areEqual(2, configs.length);
    Assert.isTrue(configs[1]?.includes(JSON.stringify(join("models", "hear", "encoder.int8.onnx"))) ?? false);
  }
}
