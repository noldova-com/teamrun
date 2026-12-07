/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Approval, ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, ApprovalStatus, ContentClip, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { WireContent } from "@noldova/teamrun.runtime";

@TestClass
export class HeldCutTests {
  @TestMethod
  public countsAndDropsTheCutAndClipEntriesInsideWhatALaterCutRemoves(): void {
    const keys = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index]));
    const last = { note: "x".repeat(10_000), cells: Array.from({ length: 300_000 }, (_, index) => index) };

    const event = HeldCutTests.eventOf({ ...keys, last });

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 100_001 }]), JSON.stringify(event["cuts"]));
    Assert.areEqual("[]", JSON.stringify(event["clips"]));
    Assert.isTrue(Object.isUndefined(HeldCutTests.fieldOf(event["payload"], "last")));
  }

  @TestMethod
  public keepsTheCutAndClipEntriesOutsideWhatALaterCutRemoves(): void {
    const keys = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`k${String(index)}`, index]));
    const first = { note: "x".repeat(10_000), cells: Array.from({ length: 300_000 }, (_, index) => index) };

    const event = HeldCutTests.eventOf({ first, ...keys });
    const cuts = event["cuts"];
    const clips = event["clips"];

    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.areEqual(JSON.stringify([ContentClip.pathOf(["payload", "first", "cells"]), ContentClip.pathOf(["payload"])]),
      JSON.stringify(Array.isArray(cuts) ? cuts.map(t => ContentClip.fromJson(t).path) : []));
    Assert.areEqual(JSON.stringify([ContentClip.pathOf(["payload", "first", "note"])]),
      JSON.stringify(Array.isArray(clips) ? clips.map(t => ContentClip.fromJson(t).path) : []));
  }

  private static eventOf(payload: JsonValue): JsonObject {
    const event = WireContent.eventOf(new Approval("a1", "m1", ApprovalKind.FileChange, "Write", "Write a.txt", payload,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null).toJson());
    return HeldCutTests.isObject(event) ? event : {};
  }

  private static fieldOf(value: JsonValue | undefined, field: string): JsonValue | undefined {
    return HeldCutTests.isObject(value) ? value[field] : undefined;
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
