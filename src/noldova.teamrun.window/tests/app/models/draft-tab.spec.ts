/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MessageAttachment } from "@noldova/teamrun.protocol";

import { ChatDraft } from "../../../src/app/models/chat-draft";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { DraftTab } from "../../../src/app/models/draft-tab";
import { SavedAttachment } from "../../../src/app/models/saved-attachment";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("DraftTab", () => {
  it("hands each step to the chat's draft, and its missing files over once", async () => {
    const owner = new ChatDraft("c1", new ChatStoreService(SampleData.createContext()), new FakeClock(0), 1, () => () => undefined,
      () => undefined, () => undefined, () => Promise.resolve());
    const draft = new ComposerDraft("c1", "hello", [new SavedAttachment(new MessageAttachment("a.txt", "text/plain", 1, "D:/a.txt"))]);
    const steps = [vi.spyOn(owner, "edit").mockReturnValue(), vi.spyOn(owner, "take").mockReturnValue(draft), vi.spyOn(owner, "startSending").mockReturnValue(),
      vi.spyOn(owner, "endSending").mockReturnValue(), vi.spyOn(owner, "flush").mockResolvedValue(true), vi.spyOn(owner, "release").mockReturnValue()];
    const tab = new DraftTab(owner, { leaveEdit: () => undefined, show: () => undefined }, draft);
    tab.missing = ["gone.txt"];

    tab.edit(draft);
    const taken = tab.take();
    tab.startSending();
    tab.endSending(true);
    const isSaved = await tab.flush();
    tab.release();

    expect([taken, isSaved, tab.isReading, tab.takeMissing(), tab.takeMissing()]).toEqual([draft, true, false, ["gone.txt"], null]);
    expect(steps.map(t => t.mock.calls)).toEqual([[[tab, draft]], [[tab]], [[tab]], [[tab, true]], [[]], [[tab]]]);
  });
});
