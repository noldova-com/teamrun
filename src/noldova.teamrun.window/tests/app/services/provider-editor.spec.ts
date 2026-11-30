/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { DialogService } from "@noldova/ui.components.angular";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ProviderEditor } from "../../../src/app/services/provider-editor";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ProviderEditor", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;

  beforeEach(async () => {
    context = SampleData.createContext();
    TestBed.configureTestingModule({});
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
  });

  afterEach(async () => {
    await Wait.until(() => expect(document.querySelector("nol-teamrun-provider-dialog")).toBeNull());
    ChatStoreService.release(context);
  });

  it("opens the provider's dialog on its name, chooses its folder through the window, and closes from the dialog", async () => {
    ProviderEditor.open(TestBed.inject(DialogService), store, context, SampleData.provider);
    await Wait.until(() => expect(document.activeElement?.classList.contains("nol-teamrun-provider-name")).toBe(true));
    const name = document.activeElement instanceof HTMLInputElement ? document.activeElement.value : null;
    context.chosenFolder = "D:\\profiles\\other";

    PartReads.one(document, "nol-teamrun-provider-dialog .nol-teamrun-choose-folder").click();
    const folder = PartReads.one(document, "nol-teamrun-provider-dialog .nol-teamrun-profile-folder");
    await Wait.until(() => expect(folder instanceof HTMLInputElement ? folder.value : null).toBe("D:\\profiles\\other"));
    const chosen = context.folderChoices;
    PartReads.one(document, "nol-teamrun-provider-dialog .nol-teamrun-cancel").click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-provider-dialog")).toBeNull());

    expect([name, chosen]).toEqual([SampleData.provider.label, 1]);
  });
});
