/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { MessageIdParams, MethodName, ReplyPage, ReplySummary } from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { JoinedFiles } from "../fixtures/joined-files.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ChangesViewComponent } from "../../src/app/components/changes-view/changes-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";

describe("the approving page's docs shot of the Edited files panel", () => {
  const { innerWidth: viewportWidth, innerHeight: viewportHeight } = window;
  const link = "@@ -4,3 +4,3 @@\n ## Read more\n-See the [changes](/changelog).\n+See the [changes](/releases).\n";
  const links = "@@ -8,2 +8,3 @@\n test(\"links\", async () => {\n+  await expectPage(\"/releases\");\n });\n";
  const replies = [JoinedFiles.replyOf(1, "The link now opens the new page.", JoinedFiles.edit("docs/install.md", link),
    JoinedFiles.edit("docs/guides/links.md", String.empty, "move", 1)),
    JoinedFiles.replyOf(2, "The link has a test now.", JoinedFiles.edit("tests/links.test.ts", links),
      JoinedFiles.edit("docs/install.png", String.empty, "add", 1),
      JoinedFiles.edit("docs/setup.md", "@@ -1,2 +0,0 @@\n-# Set up\n-Moved to the install page.\n", "delete", 2))];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ChangesViewComponent>;

  beforeEach(async () => {
    await page.viewport(1400, 1300);
    context = SampleData.createContext()
      .answer(MethodName.MessageChangesPage, () => new ReplyPage(replies.map(t => ReplySummary.fromMessage(t)).toReversed(), false, false, false).toJson())
      .answer(MethodName.MessageDetails, t => Required.of(replies.find(u => u.id === MessageIdParams.fromJson(t).messageId)).toJson());
    TestBed.configureTestingModule({
      imports: [ChangesViewComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, CodeHighlightingFixture.sharedShiki,
        { provide: ClockService, useValue: new FakeClock(Date.parse(SampleData.timestamp) + 60_000) }]
    });
    fixture = TestBed.createComponent(ChangesViewComponent);
    const element = fixture.nativeElement as HTMLElement;
    element.style.width = "560px";
    element.style.height = "560px";
    element.style.zoom = "2";
    fixture.autoDetectChanges();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(element.querySelectorAll("nol-teamrun-edited-files .name")).toHaveLength(5), MarkdownWait.coldImport);
  });

  afterEach(async () => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("shows two replies' files, the first open with its changes and the second closed, in light and dark", async () => {
    const element = fixture.nativeElement as HTMLElement;
    Required.of(element.querySelector<HTMLElement>("nol-teamrun-edited-files .name")).click();
    await Wait.until(() => expect(element.querySelectorAll("nol-teamrun-edited-files .diff > div")).toHaveLength(4));

    await DocsShot.takeAsync("approving-edited-files", Required.of(element.querySelector<HTMLElement>(".nol-virtual-list-rows")), true);
  });
});
