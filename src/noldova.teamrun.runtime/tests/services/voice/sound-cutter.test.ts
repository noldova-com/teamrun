/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SoundCutter } from "@noldova/teamrun.runtime";

@TestClass
export class SoundCutterTests {
  @TestMethod
  public holdsTheStartUntilItHasEnoughAndCutsTheSilenceAroundTheSpeech(): void {
    const pieces: Float32Array[] = [];
    const cutter = new SoundCutter(5_000, t => pieces.push(t));
    const begun: boolean[] = [];
    for (const [length, loudness] of [[4_000, 0], [3_000, 0.5], [3_000, 0.5], [2_000, 0]] as const) {
      cutter.add(new Float32Array(length).fill(loudness));
      begun.push(cutter.isBegun);
    }
    cutter.end();

    Assert.areEqual("false,false,true,true", begun.join());
    Assert.areEqual("6960,960", pieces.map(t => t.length).join());
    Assert.areEqual("0,0.5,0", [pieces[0]?.[0], pieces[0]?.[3_000], pieces[1]?.at(-1)].join());
  }

  @TestMethod
  public passesShortSpeechOnAtItsEndAndFadesOnlyItsEndWithoutSilenceAroundIt(): void {
    const pieces: Float32Array[] = [];
    const cutter = new SoundCutter(5_000, t => pieces.push(t));
    cutter.add(new Float32Array(1_000).fill(0.5));
    cutter.end();

    Assert.areEqual("1000", pieces.map(t => t.length).join());
    Assert.isFalse(cutter.isBegun);
    Assert.areEqual("0.5,0.5,0", [pieces[0]?.[0], pieces[0]?.[500], pieces[0]?.at(-1)].join());
  }

  @TestMethod
  public passesNoSoundOnWhenNoneCame(): void {
    const pieces: Float32Array[] = [];

    new SoundCutter(5_000, t => pieces.push(t)).end();

    Assert.areEqual(0, pieces.length);
  }
}
