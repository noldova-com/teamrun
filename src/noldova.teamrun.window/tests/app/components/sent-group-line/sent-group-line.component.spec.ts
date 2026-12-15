/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { TestBed } from "@angular/core/testing";

import { WindowPartTokens } from "@noldova/desktop.window";

import { SentGroupLineComponent } from "../../../../src/app/components/sent-group-line/sent-group-line.component";
import { SentGroup } from "../../../../src/app/models/sent-group";
import { SentMessage } from "../../../../src/app/models/sent-message";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";

describe("SentGroupLineComponent", () => {
  it("counts its messages, names each teammate once, says whether it's open, and toggles from its words and its chevron", () => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: SampleData.createContext() }, ChatStoreService.provider] });
    const fixture = TestBed.createComponent(SentGroupLineComponent);
    const toggled = vi.fn();
    fixture.componentInstance.toggled.subscribe(toggled);
    const messages = ["Bob", "Alice", "Bob"].map((t, index) => new SentMessage(index, "c2", null, SendSteps.recipients(t), "Hi"));
    fixture.componentRef.setInput("group", new SentGroup(messages));
    fixture.componentRef.setInput("isOpen", false);
    fixture.detectChanges();
    const root = PartReads.elementOf(fixture.nativeElement);
    const toggle = PartReads.one(root, ".sent-toggle");
    const closed = [PartReads.text(root, ".sent-toggle"), toggle.getAttribute("aria-expanded"), PartReads.text(root, ".sent-chevron")];
    toggle.click();
    PartReads.one(root, ".sent-chevron").click();
    fixture.componentRef.setInput("isOpen", true);
    fixture.detectChanges();

    expect(closed).toEqual(["3 messages to Bob, Alice", "false", Resources.collapsedIcon]);
    expect([toggled.mock.calls.length, toggle.getAttribute("aria-expanded"), PartReads.text(root, ".sent-chevron")]).toEqual([2, "true", Resources.expandedIcon]);
  });
});
