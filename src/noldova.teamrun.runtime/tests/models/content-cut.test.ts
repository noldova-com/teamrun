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
import { ContentCut } from "@noldova/teamrun.runtime";

@TestClass
export class ContentCutTests {
  @TestMethod
  public holdsAContainerWithItsPathItsLengthAndTheSizeOfEachEntry(): void {
    const clip = new ContentClip(ContentClip.pathOf(["payload", "cells"]), 2);
    const cut = new ContentCut(clip, [1, 22], 7, [1, 3]);

    Assert.isTrue(cut.clip === clip);
    Assert.areEqual("[1,22] 7 [1,3]", `${JSON.stringify(cut.value)} ${String(cut.length)} ${JSON.stringify(cut.sizes)}`);
  }
}
