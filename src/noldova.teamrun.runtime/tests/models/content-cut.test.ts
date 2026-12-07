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
export class ContentCutTests {
  @TestMethod
  public namesACutContainerByItsPathAndFullCountAndKeepsAsManyEntriesFromItsStartAsFitThePage(): void {
    const cells = Array.from({ length: 200_000 }, (_, index) => index);

    const event = ContentCutTests.eventOf({ input: { cells } });
    const kept = ContentCutTests.fieldOf(ContentCutTests.fieldOf(ContentCutTests.fieldOf(event, "payload"), "input"), "cells");
    const count = Array.isArray(kept) ? kept.length : 0;

    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload", "input", "cells"]), length: 200_000 }]), JSON.stringify(event["cuts"]));
    Assert.areEqual(JSON.stringify(cells.slice(0, count)), JSON.stringify(kept));
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) + WireContent.lengthOf(cells[count] ?? 0) + 1 > ProtocolResources.messagePageLength);
  }

  @TestMethod
  public cutsAnObjectsFieldsFromItsEndByTheLengthEachKeyAndValueAdds(): void {
    const fields = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`key${String(index)}`, index]));

    const event = ContentCutTests.eventOf(fields);
    const kept = Object.keys(Object.isObject(event["payload"]) ? event["payload"] : {});

    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 100_000 }]), JSON.stringify(event["cuts"]));
    Assert.areEqual(JSON.stringify(Object.keys(fields).slice(0, kept.length)), JSON.stringify(kept));
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) + WireContent.lengthOf(`key${String(kept.length)}`) + WireContent.lengthOf(kept.length) + 2 > ProtocolResources.messagePageLength);
  }

  private static eventOf(payload: JsonValue): JsonObject {
    const event = WireContent.eventOf(new Approval("a1", "m1", ApprovalKind.FileChange, "Write", "Write a.txt", payload,
      [new ApprovalOption("allow", "Allow", ApprovalOutcome.Approved, ApprovalScope.Once)], ApprovalStatus.Pending, null, "t", null).toJson());
    return ContentCutTests.isObject(event) ? event : {};
  }

  private static fieldOf(value: JsonValue | undefined, field: string): JsonValue | undefined {
    return ContentCutTests.isObject(value) ? value[field] : undefined;
  }

  private static isObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
