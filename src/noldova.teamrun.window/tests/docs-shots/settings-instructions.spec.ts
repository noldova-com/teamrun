/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { InstructionKey } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { InstructionsPage } from "../fixtures/instructions-page.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";

describe("the settings page's Instructions docs shot", () => {
  let page: InstructionsPage;

  beforeEach(() => {
    page = new InstructionsPage();
  });

  afterEach(() => {
    ChatStoreService.release(page.context);
    AppearanceFixture.reset();
  });

  it("shows the table of texts with when each is sent and its status, and the edited text opened beside the new default, in light and dark", async () => {
    await page.openAsync();
    page.element().style.display = "block";
    page.element().style.boxSizing = "border-box";
    page.element().style.width = "1008px";
    page.element().style.padding = "24px";

    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-status")).toEqual(["Default", "Edited", `${Resources.instructionLockGlyph} Locked`]));
    page.one(".nol-teamrun-instruction-changed", page.row(InstructionKey.Scratch)).click();
    await Wait.until(() => expect(page.texts(".nol-markdown-compare-title")).toEqual([Resources.instructionMineTitle, Resources.instructionNewDefaultTitle]));
    await Wait.until(() => expect(page.texts(".nol-teamrun-instruction-buttons button")).toEqual([Resources.instructionKeepMineLabel,
      Resources.instructionUseDefaultLabel, Resources.editLabel]));
    await DocsShot.takeAsync("settings-instructions", page.element());
  });
});
