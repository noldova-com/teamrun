/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { CheckpointNoteStorage } from "../../fixtures/checkpoint-note-storage.fixture";

describe("CheckpointNoteDismissalsService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    CheckpointNoteStorage.clear();
  });

  it("keeps a dismissed reply's note dismissed in this window and the next, and no other reply's", () => {
    CheckpointNoteStorage.openWindow().dismiss("r1");
    const next = CheckpointNoteStorage.openWindow();

    expect([next.isDismissed("r1"), next.isDismissed("r2"), CheckpointNoteStorage.stored]).toEqual([true, false, ["r1"]]);
  });

  it("keeps both of two open windows' dismissals, each one dismissing after the other", () => {
    const first = CheckpointNoteStorage.openWindow();
    const second = CheckpointNoteStorage.openWindow();
    first.dismiss("r1");
    second.dismiss("r2");
    const next = CheckpointNoteStorage.openWindow();

    expect([CheckpointNoteStorage.stored, second.isDismissed("r1"), next.isDismissed("r1"), next.isDismissed("r2")]).toEqual([["r1", "r2"], true, true, true]);
  });

  it("hides a note another window dismissed while this one is open, follows only its own key, and stops once its window closes", () => {
    const closed = CheckpointNoteStorage.openWindow();
    const open = CheckpointNoteStorage.openWindow();
    CheckpointNoteStorage.writeElsewhere(CheckpointNoteStorage.key, "[\"r5\"]");
    localStorage.setItem(CheckpointNoteStorage.key, "[\"r5\",\"r6\"]");
    CheckpointNoteStorage.writeElsewhere("teamrun.otherSetting", "1");
    localStorage.removeItem("teamrun.otherSetting");

    expect([open.isDismissed("r5"), open.isDismissed("r6"), closed.isDismissed("r5")]).toEqual([true, false, false]);
  });

  it("keeps only the latest 200 dismissed replies, a dismissed one again counting as the latest", () => {
    const dismissals = CheckpointNoteStorage.openWindow();
    for (let index = 0; index < 200; index++)
      dismissals.dismiss(`r${index}`);
    dismissals.dismiss("r0");
    dismissals.dismiss("r200");
    const kept = CheckpointNoteStorage.openWindow();

    expect([kept.isDismissed("r0"), kept.isDismissed("r1"), kept.isDismissed("r2"), kept.isDismissed("r200")]).toEqual([true, false, true, true]);
    expect(CheckpointNoteStorage.stored).toHaveLength(200);
  });

  it.each([
    { text: "not json", kept: ["r4"] },
    { text: "{\"r1\":true}", kept: ["r4"] },
    { text: "[\"r1\",2,null,{\"id\":\"r3\"}]", kept: ["r1", "r4"] }
  ])("reads only the reply ids from stored dismissals $text, and keeps only those beside a new one", ({ text, kept }) => {
    localStorage.setItem(CheckpointNoteStorage.key, text);
    const dismissals = CheckpointNoteStorage.openWindow();

    expect([dismissals.isDismissed("r1"), dismissals.isDismissed("2"), dismissals.isDismissed("r3")]).toEqual([kept.includes("r1"), false, false]);
    dismissals.dismiss("r4");

    expect(CheckpointNoteStorage.stored).toEqual(kept);
  });

  it("dismisses nothing when the storage can't be read, and keeps a dismissal for this window when it can't be written", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage is off.");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage is full.");
    });
    const dismissals = CheckpointNoteStorage.openWindow();

    expect(dismissals.isDismissed("r1")).toBe(false);
    dismissals.dismiss("r1");

    expect(dismissals.isDismissed("r1")).toBe(true);
  });
});
