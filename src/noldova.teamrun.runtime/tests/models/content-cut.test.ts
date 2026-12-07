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
export class ContentCutTests {
  @TestMethod
  public namesACutContainerByItsPathAndFullCountAndKeepsAsManyEntriesFromItsStartAsFitThePage(): void {
    const cells = Array.from({ length: 200_000 }, (_, index) => index);

    const event = WireItems.eventOf({ input: { cells } });
    const kept = WireItems.fieldOf(WireItems.fieldOf(WireItems.fieldOf(event, "payload"), "input"), "cells");
    const count = Array.isArray(kept) ? kept.length : 0;

    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload", "input", "cells"]), length: 200_000 }]), JSON.stringify(event["cuts"]));
    Assert.areEqual(JSON.stringify(cells.slice(0, count)), JSON.stringify(kept));
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) + WireContent.lengthOf(cells[count] ?? 0) + 1 > ProtocolResources.messagePageLength);
  }

  @TestMethod
  public cutsAnObjectsFieldsFromItsEndByTheLengthEachKeyAndValueAdds(): void {
    const fields = Object.fromEntries(Array.from({ length: 100_000 }, (_, index) => [`key${String(index)}`, index]));

    const event = WireItems.eventOf(fields);
    const kept = Object.keys(Object.isObject(event["payload"]) ? event["payload"] : {});

    Assert.areEqual(JSON.stringify([{ path: ContentClip.pathOf(["payload"]), length: 100_000 }]), JSON.stringify(event["cuts"]));
    Assert.areEqual(JSON.stringify(Object.keys(fields).slice(0, kept.length)), JSON.stringify(kept));
    Assert.isTrue(WireContent.lengthOf(event) <= ProtocolResources.messagePageLength);
    Assert.isTrue(WireContent.lengthOf(event) + WireContent.lengthOf(`key${String(kept.length)}`) + WireContent.lengthOf(kept.length) + 2 > ProtocolResources.messagePageLength);
  }
}
