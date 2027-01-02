/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { VoiceSound } from "@noldova/teamrun.runtime";

@TestClass
export class VoiceSoundTests {
  @TestMethod
  public writesSamplesAsTextAndReadsThemBackCutToTheirRange(): void {
    const read = VoiceSound.toSamples(VoiceSound.fromSamples(new Float32Array([0, 0.5, -0.5, 3, -3])));

    Assert.areEqual("0.00,0.50,-0.50,1.00,-1.00", [...read].map(t => t.toFixed(2)).join());
  }

  @TestMethod
  public knowsSoundAsItWritesItFromOtherText(): void {
    const texts = ["", "BBA=", VoiceSound.fromSamples(new Float32Array(3)), "AA==", "BBA", "BBB=", "no sound"];

    Assert.areEqual("false,true,true,false,false,false,false", texts.map(t => VoiceSound.isSound(t)).join());
  }
}
