/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";

import { CheckpointNoteDismissalsService } from "../../../src/app/services/checkpoint-note-dismissals.service";

describe("CheckpointNoteDismissalsService", () => {
  const key = "teamrun.dismissedCheckpointNotes";
  const stored = (): unknown => JSON.parse(localStorage.getItem(key) ?? "null");

  const create = (): CheckpointNoteDismissalsService => {
    TestBed.resetTestingModule();
    return TestBed.inject(CheckpointNoteDismissalsService);
  };

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(key);
  });

  it("keeps a dismissed reply's note dismissed in this window and the next, and no other reply's", () => {
    create().dismiss("r1");

    expect([create().isDismissed("r1"), create().isDismissed("r2"), stored()]).toEqual([true, false, ["r1"]]);
  });

  it("keeps only the latest 200 dismissed replies, a dismissed one again counting as the latest", () => {
    const dismissals = create();
    for (let index = 0; index < 200; index++)
      dismissals.dismiss(`r${index}`);
    dismissals.dismiss("r0");
    dismissals.dismiss("r200");
    const kept = create();

    expect([kept.isDismissed("r0"), kept.isDismissed("r1"), kept.isDismissed("r2"), kept.isDismissed("r200")]).toEqual([true, false, true, true]);
    expect(stored()).toHaveLength(200);
  });

  it.each([
    { text: "not json" },
    { text: "{\"r1\":true}" },
    { text: "[\"r1\",2,null,{\"id\":\"r3\"}]" }
  ])("reads only the reply ids from stored dismissals $text", ({ text }) => {
    localStorage.setItem(key, text);
    const dismissals = create();

    expect([dismissals.isDismissed("r1"), dismissals.isDismissed("2"), dismissals.isDismissed("r3")]).toEqual([text.startsWith("["), false, false]);
  });

  it("dismisses nothing when the storage can't be read, and keeps a dismissal for this window when it can't be written", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage is off.");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage is full.");
    });
    const dismissals = create();

    expect(dismissals.isDismissed("r1")).toBe(false);
    dismissals.dismiss("r1");

    expect(dismissals.isDismissed("r1")).toBe(true);
  });
});
