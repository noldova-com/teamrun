/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Draft, MethodName } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ComposerComponent } from "../../src/app/components/composer/composer.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ComposerDefaultService } from "../../src/app/services/composer-default.service";
import { DeferredResponse } from "../fixtures/deferred-response.fixture";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the messages page's docs shot of what was typed while a chat opened, after the chat's draft", () => {
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ComposerComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const box = (): HTMLTextAreaElement => Required.of(element().querySelector("textarea"));

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatStoreService.release(context);
    ComposerDefaultService.release(context);
    AppearanceFixture.reset();
  });

  it("shows the draft, a blank line and what was typed before the draft came, in light and dark", async () => {
    const read = new DeferredResponse();
    context.answer(MethodName.DraftRead, () => read.promise);
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    fixture = TestBed.createComponent(ComposerComponent);
    fixture.componentRef.setInput("conversationId", "c1");
    element().style.display = "block";
    element().style.width = "426px";
    element().style.zoom = "2";
    fixture.detectChanges();
    box().value = "Check the lake detour too.";
    box().dispatchEvent(new Event("input", { bubbles: true }));

    read.resolve(new Draft("c1", "Write the release notes for the trail map.", [], [], 1, SampleData.timestamp).toJson());
    await fixture.whenStable();

    expect(box().value).toBe("Write the release notes for the trail map.\n\nCheck the lake detour too.");
    await DocsShot.takeAsync("messages-draft-joined", element());
  });
});
