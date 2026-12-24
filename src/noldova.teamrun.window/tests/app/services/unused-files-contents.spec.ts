/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { UnusedFilesKind } from "@noldova/teamrun.protocol";

import { ScratchRow } from "../../../src/app/models/scratch-row";
import { UnusedFilesContents } from "../../../src/app/services/unused-files-contents";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { ScratchChat } from "../../fixtures/scratch-chat.fixture";

describe("UnusedFilesContents", () => {
  it("gives an item the size it was read with, and none to one it doesn't know", async () => {
    const context = SampleData.createContext();
    const chat = new ScratchChat();
    chat.unused = new Map([[UnusedFilesKind.Pages, [ScratchChat.unusedOf("c9", 40, 3), ScratchChat.unusedOf("c7", 10, 2)]]]);
    chat.answerOn(context);
    const contents = new UnusedFilesContents(context, UnusedFilesKind.Pages);

    const { path, exists, items } = await contents.readAsync(new AbortController().signal);

    expect([path, exists, items.map(t => t.size)]).toEqual(["/home/ada/.noldova/Pages", true, [40, 10]]);
    expect(contents.questionOf(items.slice(0, 1).map(t => new ScratchRow(t, t.size))).title).toBe(`Move 3 files to the ${Resources.trashName}?`);
    expect([await contents.measureAsync("c9"), await contents.measureAsync("c8")]).toEqual([40, 0]);
  });
});
