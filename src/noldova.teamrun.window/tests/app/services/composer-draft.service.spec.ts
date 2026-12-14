/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { MethodName } from "@noldova/teamrun.protocol";

import { DraftNotSavedException } from "../../../src/app/exceptions/draft-not-saved.exception";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClockService } from "../../../src/app/services/clock.service";
import { ComposerDraftService } from "../../../src/app/services/composer-draft.service";
import { Resources } from "../../../src/resources";
import { DraftBox } from "../../fixtures/draft-box.fixture";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { StoredDrafts } from "../../fixtures/stored-drafts.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ComposerDraftService", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let stored: StoredDrafts;
  let clock: FakeClock;

  const provide = (interval: number = Resources.draftSaveInterval): ComposerDraftService => {
    TestBed.configureTestingModule({ providers: [ComposerDraftService.provider, { provide: WindowPartTokens.context, useValue: context },
      { provide: ChatStoreService, useValue: store }, { provide: ClockService, useValue: clock }, { provide: ComposerDraftService.interval, useValue: interval }] });
    return TestBed.inject(ComposerDraftService);
  };

  beforeEach(() => {
    context = SampleData.createContext();
    store = new ChatStoreService(context);
    stored = new StoredDrafts(context);
    clock = new FakeClock(Date.parse(SampleData.timestamp));
  });

  afterEach(() => {
    store.dispose();
  });

  it("gives every composer of a window one service, which gives the window one save step", () => {
    const steps = context.saves.size;
    const first = provide();
    TestBed.resetTestingModule();

    expect([provide() === first, context.saves.size - steps]).toEqual([true, 1]);
  });

  it("waits half a second before a save by default, or the interval it is given", async () => {
    expect(TestBed.inject(ComposerDraftService.interval)).toBe(Resources.draftSaveInterval);
    TestBed.resetTestingModule();
    const box = new DraftBox(provide(2000));
    await box.opened;

    box.type("hello");
    clock.advance(1999);
    expect(clock.remaining).toEqual([1]);
    clock.advance(1);

    await Wait.until(() => expect(stored.textOf("c1")).toBe("hello"));
  });

  it("saves every chat's draft on the window's save step, and refuses the close while one of them can't be saved", async () => {
    const drafts = provide();
    const boxes = ["c1", "c2"].map(t => new DraftBox(drafts, t));
    await Promise.all(boxes.map(t => t.opened));
    for (const box of boxes)
      box.type("hello");
    stored.refusesSaves = true;
    await expect(drafts.save()).rejects.toThrow(DraftNotSavedException);

    stored.refusesSaves = false;
    await Promise.all([...context.saves].map(t => t()));

    expect([stored.textOf("c1"), stored.textOf("c2"), context.count(MethodName.DraftSave)]).toEqual(["hello", "hello", 4]);
  });

  it("keeps nothing of a chat no tab shows once its draft is saved", async () => {
    const drafts = provide();
    const box = new DraftBox(drafts);
    await box.opened;
    box.type("hello");
    expect(drafts.count).toBe(1);

    box.draft.release();

    await Wait.until(() => expect([drafts.count, stored.textOf("c1")]).toEqual([0, "hello"]));
  });
});
