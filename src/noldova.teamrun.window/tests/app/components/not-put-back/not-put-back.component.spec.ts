/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ChatIdParams, EventName, MethodName, NotPutBackDoneParams, NotPutBackList, NotPutBackNotice } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { NotPutBackComponent } from "../../../../src/app/components/not-put-back/not-put-back.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HoverTooltip } from "../../../fixtures/hover-tooltip.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { ResyncCase } from "../../../fixtures/resync-case.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("NotPutBackComponent", () => {
  const menu = new NotPutBackNotice("p1", "/work/trail-site/Files not put back", "Files not put back", ["menu.html"]);
  const map = new NotPutBackNotice("p1", "/work/trail-site/Files not put back 2", "Files not put back 2", ["images/map.png", "menu.html"]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<NotPutBackComponent>;
  let ended: number;
  let kept: Map<string, readonly NotPutBackNotice[]>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const lines = (): (string | undefined)[] => [...element().querySelectorAll(".said")].map(t => t.textContent?.trim());
  const click = async (selector: string): Promise<void> => {
    Required.of(element().querySelector<HTMLElement>(selector)).click();
    await fixture.whenStable();
  };
  const render = async (chatId: string | null, count: number): Promise<void> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    fixture = TestBed.createComponent(NotPutBackComponent);
    fixture.componentRef.setInput("chatId", chatId);
    fixture.componentInstance.ended.subscribe(() => ended++);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    await Wait.until(() => expect(lines()).toHaveLength(count));
  };

  beforeEach(() => {
    ended = 0;
    kept = new Map([["c1", [menu, map]], ["c2", []]]);
    context = SampleData.createContext()
      .answer(MethodName.NotPutBackList, t => new NotPutBackList(kept.get(ChatIdParams.fromJson(t).chatId) ?? []).toJson())
      .answer(MethodName.NotPutBackDone, () => null);
  });

  afterEach(() => ChatStoreService.release(context));

  it("names the files and their folder in the chat, and takes no room in one without them, or with no chat", async () => {
    await render("c1", 2);
    const shown = [lines(), element().querySelector("section")?.getAttribute("aria-label")];
    fixture.componentRef.setInput("chatId", "c2");
    await fixture.whenStable();
    const other = [lines(), element().getBoundingClientRect().height];
    fixture.componentRef.setInput("chatId", null);
    await fixture.whenStable();

    expect(shown).toEqual([["Another version of menu.html is in the folder “Files not put back”.",
      "Other versions of 2 files are in the folder “Files not put back 2”."], "Files not put back"]);
    expect([other, lines()]).toEqual([[[], 0], []]);
  });

  it("has a flag's row, whose folder name stays readable while the files' part is cut", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    kept.set("c1", [new NotPutBackNotice("p1", menu.path, menu.folder, [`${"images/".repeat(30)}map.png`])]);
    await render("c1", 1);
    element().style.width = "40rem";
    const box = (selector: string): DOMRect => Required.of(element().querySelector(selector)).getBoundingClientRect();

    AppearanceFixture.expectPixels(box(".row").height, box(".done").height);
    AppearanceFixture.expectPixels(box(".dot").top + box(".dot").height / 2, box(".folder").top + box(".folder").height / 2);
    const folder = Required.of(element().querySelector<HTMLElement>(".folder"));
    expect([folder.scrollWidth <= folder.clientWidth, box(".done").right <= element().getBoundingClientRect().right]).toEqual([true, true]);
  });

  it("says its whole sentence on more lines in a narrow chat, with its dot and Done at the first", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    kept.set("c1", [map]);
    await render("c1", 1);
    const box = (selector: string): DOMRect => Required.of(element().querySelector(selector)).getBoundingClientRect();
    const middle = (part: DOMRect): number => part.top + part.height / 2;
    element().style.containerType = "inline-size";
    element().style.width = "18rem";
    const words = document.createRange();
    words.selectNodeContents(Required.of(element().querySelector(".files")));
    const wrapped = [...words.getClientRects()];

    expect(new Set(wrapped.map(t => Math.round(t.top))).size).toBeGreaterThan(1);
    expect(Math.abs(middle(Required.of(wrapped[0])) - middle(box(".dot")))).toBeLessThan(1);
    AppearanceFixture.expectPixels(middle(box(".done")), middle(box(".dot")));
    expect([box(".said").right <= box(".done").left, box(".folder").bottom <= box(".row").bottom]).toEqual([true, true]);
  });

  it("scrolls the lines of many folders inside eight and a half", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    const folders = Array.from({ length: 12 }, (_, index) => `${menu.folder} ${index + 2}`);
    kept.set("c1", folders.map(t => new NotPutBackNotice("p1", `/work/trail-site/${t}`, t, ["menu.html"])));
    await render("c1", 12);
    const list = Required.of(element().querySelector(".flags"));
    const row = Required.of(element().querySelector(".row")).getBoundingClientRect().height;

    AppearanceFixture.expectPixels(list.getBoundingClientRect().height, 8.5 * row);
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
  });

  it("shows the folder when its name is clicked, and says so when it can't", async () => {
    const shown = vi.spyOn(context, "showInFolderAsync");
    await render("c1", 2);

    await click(".folder");
    context.showInFolderFailure = "It is gone.";
    await click(".folder");

    expect(shown.mock.calls).toEqual([[menu.path], [menu.path]]);
    await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.title, t.text]))
      .toEqual([[Resources.chatActionTitles[ChatAction.ShowInFolder], Resources.formatShowInFolderFailed(menu.folder)]]));
  });

  it("names the files in a tooltip, the first twenty of many, and the file manager on the folder's name", async () => {
    const many = Array.from({ length: 22 }, (_, index) => `images/${index + 1}.png`);
    kept.set("c1", [map, new NotPutBackNotice("p1", "/work/trail-site/Many", "Many", many)]);
    await render("c1", 2);

    const tips: (string | null)[] = [];
    for (const target of element().querySelectorAll<HTMLElement>(".files, .folder"))
      tips.push(await HoverTooltip.readAsync(target));

    const label = FolderShowLabel.ofFolder(navigator.platform);
    expect(tips).toEqual(["images/map.png, menu.html", label, `${many.slice(0, 20).join(", ")} and 2 more`, label]);
  });

  it("reads the lines again after a folder couldn't be shown, so a deleted one goes", async () => {
    context.showInFolderFailure = "It is gone.";
    await render("c1", 2);
    kept.set("c1", [map]);

    await click(".folder");

    await Wait.until(() => expect(lines()).toHaveLength(1));
  });

  it("takes a line away once the person is done with it, and gives the focus back", async () => {
    await render("c1", 2);

    await click(".done");
    kept.set("c1", [map]);
    context.emit(EventName.NotPutBackChanged, null);

    await Wait.until(() => expect(lines()).toHaveLength(1));
    const done = NotPutBackDoneParams.fromJson(Required.of(context.parametersOf(MethodName.NotPutBackDone)));
    expect([done.identity, done.folder, done.path, ended]).toEqual(["p1", menu.folder, menu.path, 1]);
  });

  it("keeps a line and says so when it couldn't be ended", async () => {
    context.fail(MethodName.NotPutBackDone, "Busy.");
    await render("c1", 2);

    await click(".done");

    await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.title, t.text]))
      .toEqual([[Resources.chatActionTitles[ChatAction.EndNotPutBack], Resources.notPutBackNotEnded]]));
    expect(lines()).toHaveLength(2);
  });

  it.each([
    new ResyncCase("the state is invalidated", () => context.emit(EventName.StateInvalidated, null)),
    new ResyncCase("the engine asks for a resync", () => context.emit(EventName.StateResyncRequested, null))
  ])("reads the lines again when $cause", async ({ resync }) => {
    await render("c1", 2);
    kept.set("c1", [map]);

    resync();

    await Wait.until(() => expect(lines()).toHaveLength(1));
  });

  it("drops an older answer that comes late, and one that comes once it's gone", async () => {
    const [first, last] = [new DeferredResponse(), new DeferredResponse()];
    await render("c2", 0);
    context.answer(MethodName.NotPutBackList, () => first.promise);
    fixture.componentRef.setInput("chatId", "c1");
    await fixture.whenStable();
    context.answer(MethodName.NotPutBackList, () => new NotPutBackList([map]).toJson());
    context.emit(EventName.NotPutBackChanged, null);
    await Wait.until(() => expect(lines()).toHaveLength(1));

    first.resolve(new NotPutBackList([menu, map]).toJson());
    await fixture.whenStable();
    const late = lines().length;
    context.answer(MethodName.NotPutBackList, () => last.promise);
    context.emit(EventName.NotPutBackChanged, null);
    await fixture.whenStable();
    fixture.destroy();
    last.resolve(new NotPutBackList([menu, map]).toJson());
    await last.promise;

    expect([late, lines().length]).toEqual([1, 1]);
  });

  it("keeps the lines it shows when they can't be read again, and passes on a fault of its own", async () => {
    await render("c1", 2);
    context.fail(MethodName.NotPutBackList, "Busy.");
    context.emit(EventName.NotPutBackChanged, null);
    await fixture.whenStable();
    context.answer(MethodName.NotPutBackList, () => "no list");
    context.emit(EventName.NotPutBackChanged, null);
    await fixture.whenStable();
    const shown = lines().length;

    const failures = UnhandledRejections.catch();
    try {
      context.answer(MethodName.NotPutBackList, () => {
        throw new TypeError("A fault in the list.");
      });
      context.emit(EventName.NotPutBackChanged, null);

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
      expect([shown, lines().length]).toEqual([2, 2]);
    }
    finally {
      failures.stop();
    }
  });
});
