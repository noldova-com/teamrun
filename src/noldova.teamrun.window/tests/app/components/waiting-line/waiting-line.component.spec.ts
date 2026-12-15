/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalStatus } from "@noldova/teamrun.protocol";

import { WaitingNote } from "../../../../src/app/models/waiting-note";
import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SessionResets } from "../../../fixtures/session-resets.fixture";
import { WaitingLinePart } from "../../../fixtures/waiting-line-part.fixture";

describe("WaitingLineComponent", () => {
  let part: WaitingLinePart;

  afterEach(() => part.release());

  it("says who waits for the person's answer and in which chat, and opens that chat", async () => {
    part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", "m2", "Rita", SampleData.timestamp));
    const line = PartReads.one(part.root, "p");
    const glyph = PartReads.one(part.root, ".nol-teamrun-waiting-glyph");
    const text = PartReads.one(part.root, ".nol-teamrun-waiting-text");
    PartReads.one(part.root, ".nol-teamrun-waiting-chat").click();

    expect([line.getAttribute("role"), part.glyph(), glyph.getAttribute("aria-hidden"), text.id, part.text(), part.context.openedDocuments.at(-1)?.instance])
      .toEqual(["note", Resources.waitingGlyph, "true", "line-1", `Rita is waiting for your answer in Organization · Bob · ${SessionResets.time()}`, "org-bob"]);
  });

  it.each([ApprovalStatus.Approved, ApprovalStatus.Cancelled])("says the teammate waited once its request is %s", async status => {
    part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", "m2", "Rita", SampleData.timestamp));
    await part.settleAsync(status);

    expect([part.glyph(), part.text()]).toEqual([Resources.usageStoppedGlyph, `Rita waited for your answer in Organization · Bob · ${SessionResets.time()}`]);
  });

  it("says a note that names no reply is over, by the chat's own teammate, or by a teammate in a deleted chat", async () => {
    part = await WaitingLinePart.createAsync(new WaitingNote("org-bob", null, null, SampleData.timestamp));
    const named = part.text();
    part.fixture.componentRef.setInput("note", new WaitingNote("c-gone", null, null, SampleData.timestamp));
    await part.fixture.whenStable();

    expect([named, part.text(), part.root.querySelector("button")]).toEqual([`Bob waited for your answer in Organization · Bob · ${SessionResets.time()}`,
      `A teammate waited for your answer in a deleted chat · ${SessionResets.time()}`, null]);
  });
});
