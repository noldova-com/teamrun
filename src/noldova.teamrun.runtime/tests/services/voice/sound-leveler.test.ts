/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { SoundLeveler } from "@noldova/teamrun.runtime";

@TestClass
export class SoundLevelerTests {
  @TestMethod
  @TestData(0.02)
  @TestData(0.3)
  public bringsQuietAndLoudSpeechToTheSameLoudness(loudness: number): void {
    const pieces: Float32Array[] = [];
    const leveler = new SoundLeveler(() => true, t => pieces.push(t));
    leveler.add(SoundLevelerTests.tone(48_000, loudness));
    const before = pieces.length;
    leveler.end();

    Assert.areEqual("0,1", [before, pieces.length].join());
    Assert.isTrue(Math.abs(SoundLevelerTests.loudnessOf(pieces[0]) - 0.08) < 0.005, String(SoundLevelerTests.loudnessOf(pieces[0])));
  }

  @TestMethod
  public passesSoundOnAsItComesOnceItCannotWaitAndChangesItsLoudnessSlowly(): void {
    const pieces: Float32Array[] = [];
    const leveler = new SoundLeveler(() => false, t => pieces.push(t));
    leveler.add(SoundLevelerTests.tone(20_000, 0.02));
    const early = pieces.length;
    leveler.add(SoundLevelerTests.tone(20_000, 0.02));
    leveler.add(SoundLevelerTests.tone(24_000, 0.02));
    leveler.end();

    const [first, second] = pieces.map(t => SoundLevelerTests.loudnessOf(t));
    Assert.areEqual("0;40000,24000", `${String(early)};${pieces.map(t => t.length).join()}`);
    Assert.isTrue(Number(second) / Number(first) > 1 && Number(second) / Number(first) < 1.13, `${String(first)} ${String(second)}`);
  }

  @TestMethod
  public leavesSilenceSilentAndKeepsTheLoudestSamplesInRange(): void {
    const pieces: Float32Array[] = [];
    for (const sound of [new Float32Array(2_400), SoundLevelerTests.tone(48_000, 0.01).fill(0.9, 20_000, 20_010), new Float32Array(0)]) {
      const leveler = new SoundLeveler(() => true, t => pieces.push(t));
      leveler.add(sound);
      leveler.end();
    }

    Assert.areEqual("2400,48000", pieces.map(t => t.length).join());
    Assert.areEqual(0, Math.max(...pieces[0] ?? []));
    Assert.isTrue(Number(pieces[1]?.[20_005]) > 0.9 && Number(pieces[1]?.[20_005]) <= 1, String(pieces[1]?.[20_005]));
  }

  private static tone(length: number, loudness: number): Float32Array {
    return new Float32Array(length).map((_, index) => Math.SQRT2 * loudness * Math.sin(index * Math.PI / 24));
  }

  private static loudnessOf(sound: Float32Array | undefined): number {
    return Object.isUndefined(sound) ? 0 : Math.sqrt(sound.reduce((sum, t) => sum + t * t, 0) / sound.length);
  }
}
