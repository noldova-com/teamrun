/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { ChatRewindScope, MethodName } from "@noldova/teamrun.protocol";
import { DefaultTheme, DialogService, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { RewindDialogComponent } from "../../src/app/components/rewind-dialog/rewind-dialog.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";

describe("the projects page's docs shot of a rewind that makes a teammate forget the chat", () => {
  const title = "Ana will forget this chat.";
  let context: FakeWindowPartContext;

  const dialog = (): HTMLElement => Required.of(document.querySelector<HTMLElement>("nol-teamrun-rewind-dialog nol-dialog"));

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext().answer(MethodName.ChatRewindScope, () => new ChatRewindScope(null, 2, null, false, title,
      "Cursor can't go back to an earlier message, so Ana starts again and gets only the latest part of the chat.").toJson());
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("says who will forget the chat and why before the rewind, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation(SampleData.conversation.id);
    const opened = TestBed.inject(DialogService).open(RewindDialogComponent, ".nol-teamrun-confirm");
    opened.componentRef?.setInput("store", store);
    opened.componentRef?.setInput("message", SampleData.userMessage);

    await Wait.until(() => expect(dialog().querySelector(".nol-teamrun-rewind-lost-session strong")?.textContent).toBe(title));
    await DocsShot.takeAsync("projects-rewind-forgets", dialog());
    opened.close();
  });
});
