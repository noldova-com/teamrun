/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { getDebugNode } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatListParams, EventName, MethodName, NotPutBackDoneParams, NotPutBackList, NotPutBackNotice, Organization,
  OrganizationChat } from "@noldova/teamrun.protocol";
import { ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { NotPutBackComponent } from "../../../../src/app/components/not-put-back/not-put-back.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ConversationActions } from "../../../../src/app/services/conversation-actions";
import { OrganizationCatalog } from "../../../../src/app/services/organization-catalog";
import { NotPutBackStoreService } from "../../../../src/app/services/not-put-back-store.service";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HoverTooltip } from "../../../fixtures/hover-tooltip.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { ResyncCase } from "../../../fixtures/resync-case.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleNotices } from "../../../fixtures/sample-notices.fixture";
import { UnhandledRejections } from "../../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("NotPutBackComponent", () => {
  const menu = SampleNotices.of("Files not put back");
  const map = SampleNotices.of("Files not put back 2", ["images/map.png", "menu.html"]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<NotPutBackComponent>;
  let ended: number;
  let kept: readonly NotPutBackNotice[];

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
    kept = [menu, map];
    context = SampleData.createContext()
      .answer(MethodName.NotPutBackList, () => new NotPutBackList(kept).toJson())
      .answer(MethodName.NotPutBackDone, () => null);
  });

  afterEach(() => {
    NotPutBackStoreService.release(context);
    OrganizationCatalog.release(context);
    ChatStoreService.release(context);
  });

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

  it("says which files TeamRun left in place, to look at in the chat's folder, which it shows and never names by a dot", async () => {
    const left = (version: string, ...paths: readonly string[]): NotPutBackNotice =>
      new NotPutBackNotice(version, map.rootPath, map.rootPath, ".", paths, version, "7:9");
    const shown = vi.spyOn(context, "showInFolderAsync");
    kept = [menu, left("v1", "menu.html"), left("v2", "images/map.png", "menu.html"), left("v3")];
    await render("c1", 4);

    expect(lines()).toEqual(["Another version of menu.html is in the folder “Files not put back”.",
      "TeamRun left menu.html in place while it was putting files back. Another app may have saved it, or it may be incomplete. Look at it in this chat's folder.",
      "TeamRun left 2 files in place while it was putting files back. Another app may have saved them, or they may be incomplete. Look at them in this chat's folder.",
      "TeamRun left some files in place while it was putting files back. Another app may have saved them, or they may be incomplete. Look at them in this chat's folder."]);
    context.showInFolderFailure = "It is gone.";
    await click(".row:nth-child(2) .folder");
    expect(shown.mock.calls).toEqual([[map.rootPath]]);
    await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => t.text))
      .toEqual([Resources.formatShowInFolderFailed(ConversationActions.folderNameOf(map.rootPath))]));
  });

  it("shows a chat's lines in its first frame, by the folder it works in", async () => {
    const chat = (id: string, projectId: string | null, attached: string | null, own: string | null, organization: string | null): Chat =>
      new Chat(id, projectId, id, SampleData.timestamp, SampleData.timestamp, false, null, null, false, own, false, [], false, false, attached,
        Object.isNull(organization) ? null : new OrganizationChat(organization, "bob"));
    const chats = [chat("own", null, null, "/chats/own", null), chat("shop", null, "/work/shop/", "/work/shop/", null),
      chat("organization", null, null, "/chats/organization", "my-organization"), chat("elsewhere", null, null, "/chats/elsewhere", "gone"),
      chat("attached", "p1", "/work/shop", null, null)];
    const organization = new Organization("my-organization", "My organization", "/work/site", 0, SampleData.timestamp, SampleData.timestamp,
      [SampleData.departmentType], [], []);
    context.answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.ChatList, t => (ChatListParams.fromJson(t).projectId === "p1" ? [SampleData.conversation, chats[4]] : chats.slice(0, 4))
        .map(u => Required.of(u).toJson()));
    kept = [menu, ...["/chats/own", "/chats/organization", "/work/shop", "/work/site"].map(t => SampleNotices.of(t, ["menu.html"], t))];
    const store = ChatStoreService.of(context);
    await render("c1", 1);
    await Wait.until(() => expect([store.conversationsOf("p1").length, store.conversationsOf(null).length]).toEqual([2, 4]));
    context.answer(MethodName.NotPutBackList, () => new DeferredResponse().promise);
    const shown: (string | undefined)[] = [];
    for (const chatId of [...chats.map(t => t.id), "c1"]) {
      fixture.componentRef.setInput("chatId", chatId);
      fixture.detectChanges();
      shown.push([...element().querySelectorAll(".folder")].map(t => t.textContent?.trim()).join());
    }

    expect(shown).toEqual(["“/chats/own”", "“/work/shop”", "“/work/site”", "", "“/work/shop”", "“Files not put back”"]);
  });

  it("has a flag's row, whose folder name stays readable while the files' part is cut", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    kept = [SampleNotices.of(menu.folder, [`${"images/".repeat(30)}map.png`])];
    await render("c1", 1);
    element().style.containerType = "inline-size";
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
    kept = [map];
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

  it("says all of a file left in place at every width, with a folder's name that wraps like text and its full stop at the name's last word", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    kept = [new NotPutBackNotice("v1", map.rootPath, map.rootPath, ".", ["menu.html"], "v1", "7:9"), map];
    await render("c1", 2);
    element().style.containerType = "inline-size";
    const rows = [...element().querySelectorAll<HTMLElement>(".row")];
    const faults: string[] = [];
    const wrapped = new Set<Element>();
    for (let width = 18; width <= 60; width += 0.25) {
      element().style.width = `${width}rem`;
      for (const row of rows) {
        const folder = Required.of(row.querySelector<HTMLElement>(".folder"));
        const stop = document.createRange();
        stop.selectNode(Required.of(folder.nextSibling));
        const files = Required.of(row.querySelector<HTMLElement>(".files"));
        const lines = [...folder.getClientRects()];
        if (lines.length > 1)
          wrapped.add(row);
        if (stop.getBoundingClientRect().top >= Required.of(lines.at(-1)).bottom)
          faults.push(`${width}rem: the full stop is below ${String(folder.textContent)}`);
        if (row === rows[0] && (files.scrollWidth > files.clientWidth && getComputedStyle(files).overflow === "hidden"))
          faults.push(`${width}rem: the sentence is cut`);
        if (stop.getBoundingClientRect().right > Required.of(row.querySelector(".done")).getBoundingClientRect().left)
          faults.push(`${width}rem: the full stop is under Done`);
      }
    }

    expect([faults, [...wrapped]]).toEqual([[], rows]);
  });

  it("scrolls the lines of many folders inside eight and a half", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    const folders = Array.from({ length: 12 }, (_, index) => `${menu.folder} ${index + 2}`);
    kept = folders.map(t => SampleNotices.of(t));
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

  it.each(["Enter", "Space"])("shows the folder once when %s is pressed on its name, also while it is held and the folder is still opening", async key => {
    const shown = vi.spyOn(context, "showInFolderAsync").mockReturnValue(new Promise<void>(() => undefined));
    await render("c1", 2);
    const folder = Required.of(element().querySelector<HTMLElement>(".folder"));
    const repeats: boolean[] = [];
    folder.addEventListener("keydown", t => repeats.push(t.repeat));

    folder.focus();
    await userEvent.keyboard(`[${key}>3/]`);
    const held = shown.mock.calls.length;
    await userEvent.keyboard(`[${key}]`);

    expect([repeats, held, shown.mock.calls]).toEqual([[false, true, true, false], 1, [[menu.path], [menu.path]]]);
  });

  it("does nothing for another key on the folder's name", async () => {
    const shown = vi.spyOn(context, "showInFolderAsync");
    await render("c1", 2);

    Required.of(element().querySelector<HTMLElement>(".folder")).focus();
    await userEvent.keyboard("a");

    expect(shown).not.toHaveBeenCalled();
  });

  it.each(["18rem", "60rem"])("shows every space of a file's name in a chat %s wide", async width => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    kept = [new NotPutBackNotice("v1", map.rootPath, map.rootPath, ".", ["plan  A.txt"], "v1", "7:9"), SampleNotices.of(menu.folder, ["plan  A.txt"])];
    await render("c1", 2);
    element().style.containerType = "inline-size";
    element().style.width = width;

    for (const files of element().querySelectorAll<HTMLElement>(".files"))
      expect(files.innerText).toContain("plan  A.txt");
  });

  it("names the files in a tooltip, the first twenty of many, and the file manager on the folder's name, whose description has both", async () => {
    const many = Array.from({ length: 22 }, (_, index) => `images/${index + 1}.png`);
    kept = [map, SampleNotices.of("Many", many), SampleNotices.of("Some", []), menu];
    await render("c1", 4);

    const tips: (string | null)[] = [];
    for (const target of element().querySelectorAll<HTMLElement>(".files, .folder"))
      tips.push(Required.of(getDebugNode(target)).injector.get(TooltipDirective).isDisabled() ? null : await HoverTooltip.readAsync(target));
    const descriptions = [...element().querySelectorAll(".folder")].map(t => t.getAttribute("aria-description"));

    const label = FolderShowLabel.ofFolder(navigator.platform);
    expect(tips).toEqual(["images/map.png, menu.html", label, `${many.slice(0, 20).join(", ")} and 2 more`, label, null, label, "menu.html", label]);
    expect(descriptions).toEqual([`images/map.png, menu.html. ${label}`, `${many.slice(0, 20).join(", ")} and 2 more. ${label}`, label, label]);
  });

  it("names the files to the keyboard too: Tab reaches the sentence before its folder, and passes one without names", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    kept = [map, SampleNotices.of("Some", [])];
    await render("c1", 2);
    const [sentence, folder] = [Required.of(element().querySelector(".files")), Required.of(element().querySelector(".folder"))];

    await userEvent.tab();
    await Wait.until(() => expect(PartReads.text(document, "nol-tooltip")).toBe("images/map.png, menu.html"));
    const ring = getComputedStyle(sentence).outlineStyle;
    const reached = [document.activeElement];
    for (let press = 0; press < 3; press++) {
      await userEvent.tab();
      reached.push(document.activeElement);
    }

    expect(ring).toBe("solid");
    expect(reached).toEqual([sentence, folder, element().querySelector(".done"), [...element().querySelectorAll(".folder")][1]]);
  });

  it("reads the lines again after a folder couldn't be shown, so a deleted one goes", async () => {
    context.showInFolderFailure = "It is gone.";
    await render("c1", 2);
    kept = [map];

    await click(".folder");

    await Wait.until(() => expect(lines()).toHaveLength(1));
  });

  it("takes a line away once the person is done with it, and gives the focus back", async () => {
    await render("c1", 2);

    await click(".done");
    kept = [map];
    context.emit(EventName.NotPutBackChanged, null);

    await Wait.until(() => expect(lines()).toHaveLength(1));
    const done = NotPutBackDoneParams.fromJson(Required.of(context.parametersOf(MethodName.NotPutBackDone)));
    expect([done.identity, done.folder, done.path, done.version, done.mark, ended]).toEqual(["p1", menu.folder, menu.path, "v1", "7:9", 1]);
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
    kept = [map];

    resync();

    await Wait.until(() => expect(lines()).toHaveLength(1));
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
