/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AcpAgentListing, MethodName } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { AcpAgentsBrowser } from "../../../src/app/services/acp-agents-browser";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../fixtures/part-reads.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("AcpAgentsBrowser", () => {
  let context: FakeWindowPartContext;

  afterEach(() => ChatStoreService.release(context));

  it("opens the ACP agents dialog on its search for the store, and closes it once the dialog is done", async () => {
    context = SampleData.createContext().answer(MethodName.AcpAgentList, () => new AcpAgentListing([], [], null, SampleData.timestamp).toJson());
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    let closed = 0;

    const dialog = AcpAgentsBrowser.open(TestBed.inject(DialogService), store);
    dialog.closed.subscribe(() => closed++);
    await Wait.until(() => expect(document.activeElement?.classList.contains("nol-teamrun-acp-search")).toBe(true));
    const opened = [dialog.componentInstance?.store(), document.querySelectorAll("nol-teamrun-acp-agents-dialog").length];
    PartReads.one(document, "nol-teamrun-acp-agents-dialog .nol-teamrun-acp-done").click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-acp-agents-dialog")).toBeNull());

    expect([opened, closed]).toEqual([[store, 1], 1]);
  });
});
