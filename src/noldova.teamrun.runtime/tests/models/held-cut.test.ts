/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ContentClip, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { WireContent } from "@noldova/teamrun.runtime";

import { WireItems } from "../fixtures/wire-items.fixture.js";

@TestClass
export class HeldCutTests {
  @TestMethod
  public countsAndDropsTheCutAndClipEntriesInsideWhatALaterCutRemoves(): void {
    const keys = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index]));
    const last = { note: "x".repeat(10_000), cells: Array.from({ length: 300_000 }, (_, index) => index) };

    const event = WireItems.eventOf({ ...keys, last });

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 100_001 }]), JSON.stringify(event["cuts"]));
    Assert.areEqual("[]", JSON.stringify(event["clips"]));
    Assert.isTrue(Object.isUndefined(WireItems.fieldOf(event["payload"], "last")));
  }

  @TestMethod
  public keepsTheCutAndClipEntriesOutsideWhatALaterCutRemoves(): void {
    const keys = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index]));
    const first = { note: "x".repeat(10_000), cells: Array.from({ length: 300_000 }, (_, index) => index) };

    const event = WireItems.eventOf({ first, ...keys });
    const cuts = event["cuts"];
    const clips = event["clips"];

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([ContentClip.pathOf(["payload", "first", "cells"]), ContentClip.pathOf(["payload"])]),
      JSON.stringify(Array.isArray(cuts) ? cuts.map(t => ContentClip.fromJson(t).path) : []));
    Assert.areEqual(JSON.stringify([ContentClip.pathOf(["payload", "first", "note"])]),
      JSON.stringify(Array.isArray(clips) ? clips.map(t => ContentClip.fromJson(t).path) : []));
  }
}
