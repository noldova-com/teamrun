/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, LinkedFile, Message, MessageDetail, MessageStatus, MethodName, ReplyPage, ReplySummary } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { EmulatedMediaFixture } from "../fixtures/emulated-media.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { Required } from "../fixtures/required.fixture";
import { RightClick } from "../fixtures/right-click.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ActivityViewComponent } from "../../src/app/components/activity-view/activity-view.component";
import { FolderShowLabel } from "../../src/app/models/folder-show-label";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { TimeFormatService } from "../../src/app/services/time-format.service";
import { Resources } from "../../src/resources";

describe("the approving page's docs shot of a file chip's menu in the Activity panel", () => {
  const at = SampleData.timestamp;
  const thought = "The fix goes in the runtime.\n[The architecture](documents/ARCHITECTURE.md) lays out its parts.";
  const thinking = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
    at, at, null), MessageStatus.Completed, [new MessageDetail(0, DetailKind.Reasoning, thought, null, at)]);
  const chip = ".step-thought a.nol-link-reference-chip";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ActivityViewComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeAll(() => EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce"));

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext()
      .answer(MethodName.MessageActivityPage, () => new ReplyPage([ReplySummary.fromMessage(thinking)], false, false, false).toJson())
      .answer(MethodName.MessageSummary, () => ReplySummary.fromMessage(thinking).toJson())
      .answer(MethodName.MessageDetails, () => thinking.toJson())
      .answer(MethodName.LinkedFileRead, () => new LinkedFile("ARCHITECTURE.md", "repo/documents", "# Architecture", at,
        "D:\\repo\\documents\\ARCHITECTURE.md").toJson());
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: new FakeClock(Date.parse(at)) },
        ChatStoreService.provider]
    });
    fixture = TestBed.createComponent(ActivityViewComponent);
    element().style.display = "block";
    element().style.width = "420px";
    element().style.height = "260px";
    element().style.zoom = "2";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    TimeFormatService.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  afterAll(() => EmulatedMediaFixture.resetAsync());

  it("opens the menu of Open and the system's folder item on the chip of a file a thought links to, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(store.folderOf("c1")).toBe("D:\\repo"));
    await Wait.until(() => expect(element().querySelector("nol-teamrun-activity-block button.step")).not.toBeNull(), MarkdownWait.coldImport);
    Required.of(element().querySelector<HTMLButtonElement>("nol-teamrun-activity-block button.step")).click();
    await Wait.until(() => expect(element().querySelector(chip)?.textContent ?? "").toContain("ARCHITECTURE.md"), MarkdownWait.coldImport);
    await Wait.until(() => expect(element().querySelector("nol-teamrun-activity-block")?.textContent ?? "").toContain("lays out its parts."));
    await document.fonts.ready;
    const link = Required.of(element().querySelector<HTMLElement>(chip));
    const bounds = Required.of([...link.getClientRects()].at(-1));
    link.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: bounds.left + 2, clientY: bounds.bottom }));
    await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
    const menu = Required.of(document.querySelector<HTMLElement>(".nol-menu-pane nol-menu"));
    menu.style.transformOrigin = "top left";
    menu.style.transform = "scale(2)";
    await DocsShot.takeAsync("file-chip-menu", element());
    expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]);
  });
});
