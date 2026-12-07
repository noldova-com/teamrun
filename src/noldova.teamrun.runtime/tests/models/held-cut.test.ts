/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ContentClip } from "@noldova/teamrun.protocol";
import { HeldCut } from "@noldova/teamrun.runtime";

@TestClass
export class HeldCutTests {
  @TestMethod
  public holdsACutOrClipEntryWithItsClipAndItsLength(): void {
    const clip = new ContentClip(ContentClip.pathOf(["payload", "cells"]), 2);
    const entry = clip.toJson();
    const held = new HeldCut(clip, entry, 41);

    Assert.isTrue(held.clip === clip);
    Assert.isTrue(held.entry === entry);
    Assert.areEqual(41, held.length);
  }
}
