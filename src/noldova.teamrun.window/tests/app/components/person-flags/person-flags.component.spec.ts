/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatListParams, ChatMember, MethodName, OrganizationChat, type PersonFlag, PersonFlagIdParams } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { PersonFlagsComponent } from "../../../../src/app/components/person-flags/person-flags.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { PersonFlagStoreService } from "../../../../src/app/services/person-flag-store.service";
import { TeammateStatusStoreService } from "../../../../src/app/services/teammate-status-store.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HoverTooltip } from "../../../fixtures/hover-tooltip.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { SlowDoubleClick } from "../../../fixtures/slow-double-click.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("PersonFlagsComponent", () => {
  const branch = SampleFlags.of("f1", "Which branch should I release from?");
  const slow = SampleFlags.of("f2", "Two tests are slow.");
  const price = SampleFlags.of("f3", "The price page needs your words.", "bob", "c1", 7);
  const elsewhere = SampleFlags.of("f4", "Another chat's.", "alice", "c2");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<PersonFlagsComponent>;
  let answered: string[];
  let ended: number;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const rows = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".row")];
  const lines = (): (string | undefined)[] => [...element().querySelectorAll(".line")].map(t => t.textContent?.trim());
  const more = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".more");
  const click = async (button: HTMLElement | null | undefined): Promise<void> => {
    Required.of(button).click();
    await fixture.whenStable();
  };
  const render = async (...flags: readonly PersonFlag[]): Promise<void> => {
    SampleFlags.listIn(context, ...flags);
    SampleFlags.findIn(context, ...flags);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    fixture = TestBed.createComponent(PersonFlagsComponent);
    fixture.componentRef.setInput("chatId", "c1");
    fixture.componentInstance.answer.subscribe(t => answered.push(t.id));
    fixture.componentInstance.ended.subscribe(() => ended++);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(PersonFlagStoreService.of(context).flags()).toHaveLength(flags.length));
    await fixture.whenStable();
  };

  beforeEach(() => {
    context = SampleData.createContext();
    answered = [];
    ended = 0;
  });

  afterEach(() => {
    ChatDetails.release(context);
    PersonFlagStoreService.release(context);
    TeammateStatusStoreService.release(context);
    ChatStoreService.release(context);
  });

  it("takes no room while the chat has no flag", async () => {
    await render(elsewhere);

    expect([element().querySelector("section"), element().getBoundingClientRect().height]).toEqual([null, 0]);
  });

  it("shows one flag on one line with the blue dot, Answer and Done, and no count", async () => {
    await render(branch, elsewhere);

    expect([lines(), [...element().querySelectorAll("button")].map(t => t.textContent?.trim()), element().querySelector("section")?.getAttribute("aria-label"),
      element().querySelector(".dot")?.closest("[aria-hidden='true']")?.localName])
      .toEqual([[branch.line], [branch.line, "Answer", "Done"], "For you, no rush", "nol-teamrun-teammate-status"]);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    PointedRow.applyLook();
    await render(branch, slow, price);
    await click(more());
    expect(rows().length).toBeGreaterThan(2);

    for (const row of rows())
      expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("shows the newest alone with how many more there are, opens the rest above it, and closes them again", async () => {
    await render(branch, slow, price);
    const closed = [lines(), more()?.textContent?.trim(), more()?.getAttribute("aria-expanded")];
    const bottom = rows().at(-1)?.getBoundingClientRect().height ?? 0;

    await click(more());
    const open = [lines(), more()?.textContent?.trim(), more()?.getAttribute("aria-expanded")];
    AppearanceFixture.expectPixels(rows().at(-1)?.getBoundingClientRect().height ?? 0, bottom);
    await click(more());

    expect([closed, open, lines()]).toEqual([[[price.line], "2 more", "false"],
      [[branch.line, slow.line, price.line], Resources.showLessLabel, "true"], [price.line]]);
  });

  it("closes the rest again in another chat", async () => {
    await render(branch, slow, elsewhere, SampleFlags.of("f5", "And one more.", "alice", "c2"));
    await click(more());

    fixture.componentRef.setInput("chatId", "c2");
    await fixture.whenStable();

    expect([lines(), more()?.getAttribute("aria-expanded")]).toEqual([["And one more."], "false"]);
  });

  it("shows the message of a flag whose line is pressed", async () => {
    await render(price);

    await click(element().querySelector<HTMLElement>(".line"));

    await Wait.until(() => expect(ChatStoreService.of(context).focus()).toEqual(new MessageFocus("c1", "m-f3", 7)));
  });

  it("gives the flag to answer, and ends the one the person is done with", async () => {
    await render(branch, price);

    await click(element().querySelector<HTMLElement>(".answer"));
    await click(element().querySelector<HTMLElement>(".done"));

    await Wait.until(() => expect(lines()).toEqual([branch.line]));
    expect([answered, ended, PersonFlagIdParams.fromJson(Required.of(context.parametersOf(MethodName.PersonFlagDone))).flagId]).toEqual([["f3"], 1, "f3"]);
  });

  it("keeps a flag and says so when it couldn't be ended", async () => {
    await render(branch);
    context.fail(MethodName.PersonFlagDone, "Busy.");

    await click(element().querySelector<HTMLElement>(".done"));

    await Wait.until(() => expect(context.shownNotices(Resources.chatActionFailedNotice).map(t => [t.title, t.text]))
      .toEqual([[Resources.chatActionTitles[ChatAction.EndFlag], Resources.flagNotEnded]]));
    expect(lines()).toEqual([branch.line]);
  });

  it.each([".more", ".answer"])("puts the buttons under a text that doesn't fit beside them, the first label flush with it: %s", async first => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    await render(...first === ".more" ? [branch, price] : [price]);
    const box = (selector: string): DOMRect => Required.of(element().querySelector(selector)).getBoundingClientRect();
    const middle = (selector: string): number => box(selector).top + box(selector).height / 2;

    element().style.width = "60rem";
    AppearanceFixture.expectPixels(middle(".actions"), middle(".line"));
    AppearanceFixture.expectPixels(middle(".dot"), middle(".line"));
    const width = box(first).width;
    const gap = Number.parseFloat(getComputedStyle(Required.of(element().querySelector(".row"))).columnGap);
    const needed = box(".line").right - box(".flags").left + gap + box(".actions").width;

    element().style.width = `${needed + 1}px`;
    AppearanceFixture.expectPixels(middle(".actions"), middle(".line"));

    element().style.width = `${needed - 1}px`;
    expect(box(".actions").top).toBeGreaterThanOrEqual(box(".line").bottom - 1);
    const label = document.createRange();
    label.selectNodeContents(Required.of(element().querySelector(`${first} .label`)));
    const text = label.getBoundingClientRect();
    AppearanceFixture.expectPixels(text.left, box(".line").left);
    AppearanceFixture.expectPixels(box(first).width, width);
    AppearanceFixture.expectPixels(box(first).width, Math.max(box(".done").width, text.width + 2 * (text.left - box(first).left)));
    AppearanceFixture.expectPixels(middle(".dot"), middle(".line"));
  });

  it("puts the buttons on more lines within the note when they don't fit on one, folded and open", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    await render(branch, price);
    element().style.width = "60rem";
    const widthOf = (selector: string): number => Required.of(element().querySelector(selector)).getBoundingClientRect().width;
    const buttons = (): DOMRect[] => [...Required.of(rows().at(-1)).querySelectorAll(".actions button")].map(t => t.getBoundingClientRect());
    const edge = (): number => Required.of(element().querySelector(".flags")).getBoundingClientRect().right;
    const outside = (): number => buttons().filter(t => t.right > edge() + 1).length;
    const isOnOneLine = (): boolean => new Set(buttons().map(t => Math.round(t.top))).size === 1;

    const margin = Number.parseFloat(getComputedStyle(Required.of(element().querySelector(".actions"))).marginInlineStart);
    element().style.width = `${widthOf(".flags") - widthOf(".note") + widthOf(".actions") + margin - 4}px`;
    const folded = [outside(), isOnOneLine()];
    await click(more());

    expect([folded, [outside(), isOnOneLine()]]).toEqual([[0, false], [0, false]]);
  });

  it("keeps the buttons beside a short line in the same narrow chat", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
    await render(SampleFlags.of("f6", "Logo?"));
    element().style.width = "18rem";
    const line = Required.of(element().querySelector(".line")).getBoundingClientRect();
    const actions = Required.of(element().querySelector(".actions")).getBoundingClientRect();

    AppearanceFixture.expectPixels(actions.top + actions.height / 2, line.top + line.height / 2);
  });

  it("cuts a long line short and keeps the buttons whole in a narrow chat", async () => {
    await render(SampleFlags.of("f9", "A line much longer than a narrow chat can show beside its two buttons. ".repeat(2).trim()), branch, price);
    element().style.width = "20rem";
    await click(more());
    const line = Required.of(element().querySelector<HTMLElement>(".line"));
    const done = Required.of(element().querySelector<HTMLElement>(".done"));

    expect([line.scrollWidth > line.clientWidth, getComputedStyle(line).textOverflow, done.scrollWidth <= done.clientWidth,
      done.getBoundingClientRect().right <= element().getBoundingClientRect().right + 1]).toEqual([true, "ellipsis", true, true]);
  });

  describe("with flags in other chats", () => {
    const chats = [SampleData.conversation, new Chat("c2", "p1", "Icon set", SampleData.timestamp, SampleData.timestamp),
      new Chat("c3", "p1", "Docs search", SampleData.timestamp, SampleData.timestamp)];
    const many = (count: number): readonly PersonFlag[] =>
      Array.from({ length: count }, (_, t) => SampleFlags.at(`2026-09-10T08:${String(t + 10)}:00.000Z`, `o${t + 1}`, "alice", t % 2 === 0 ? "c2" : "c3"));
    const said = (index: number): string => `${index % 2 === 1 ? "Icon set" : "Docs search"}: Flag o${index}`;
    const list = (): HTMLElement | null => element().querySelector<HTMLElement>(".elsewhere");
    const others = (): (string | undefined)[] => [...element().querySelectorAll(".elsewhere .line")].map(t => t.textContent?.trim());
    const rest = (): HTMLButtonElement | null => element().querySelector<HTMLButtonElement>(".elsewhere-more");
    const renderAll = async (shown: readonly Chat[], ...flags: readonly PersonFlag[]): Promise<void> => {
      new TeammateFixture(context).members.push(new ChatMember("c2", "bob", "t", null, false));
      context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1" ? shown.map(u => u.toJson()) : []);
      ChatDetails.register(context);
      const store = ChatStoreService.of(context);
      await Wait.until(() => expect(store.conversationsOf("p1")).toHaveLength(shown.length));
      await store.selectConversation("c1");
      await render(...flags);
    };

    it("lists them under the chat's own flag, newest first, each with its chat's name and the blue dot, without Answer or Done", async () => {
      await renderAll(chats, ...many(3), branch, SampleFlags.of("f7", "Zoe isn't in this chat.", "zoe", "c2"));

      expect([lines(), others(), rest(), list()?.getAttribute("aria-label"), list()?.querySelectorAll(".dot").length, list()?.querySelectorAll("button").length,
        element().querySelectorAll(".answer, .done").length]).toEqual([[branch.line, said(3), said(2), said(1)], [said(3), said(2), said(1)], null,
        "For you in other chats", 3, 3, 2]);
    });

    it("shows them without a flag of the chat's own, and nothing of a chat that is gone", async () => {
      await renderAll(chats, ...many(1), SampleFlags.of("f8", "Gone.", "alice", "c9"));

      expect([lines(), element().querySelector("section")?.getAttribute("aria-label")]).toEqual([[said(1)], "For you, no rush"]);
    });

    it("lists the flags of an Organization chat's own teammate before that teammate has a message there", async () => {
      const own = new Chat("c1", "p1", "Bob", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false, null,
        new OrganizationChat("o1", "bob"));
      await renderAll([own, ...chats.slice(1)], SampleFlags.of("f9", "Which icon?", "bob", "c2"));

      expect(others()).toEqual(["Icon set: Which icon?"]);
    });

    it("shows three and how many more there are, opens them all in place and closes them again", async () => {
      await renderAll(chats, ...many(5));
      const closed = [others(), rest()?.textContent?.trim(), rest()?.getAttribute("aria-expanded")];

      await click(rest());
      const open = [others(), rest()?.textContent?.trim(), rest()?.getAttribute("aria-expanded")];
      await click(rest());

      expect([closed, open, others()]).toEqual([[[said(5), said(4), said(3)], "Show 2 more", "false"],
        [[said(5), said(4), said(3), said(2), said(1)], Resources.showLessLabel, "true"], [said(5), said(4), said(3)]]);
    });

    it.each([[1, 1, "Show 4 more"], [3, 3, "Show 2 more"], [5, 5, undefined], [9, 5, undefined]])(
      "shows as many as the setting's %i at once, and says how many more", async (count, shown, label) => {
        await renderAll(chats, ...many(5));

        context.changeSetting(Resources.otherChatFlagsSetting, count);
        await fixture.whenStable();

        expect([others().length, rest()?.textContent?.trim()]).toEqual([shown, label]);
      });

    it("drops one that ends elsewhere at once, and keeps the list open while it changes, but not in another chat", async () => {
      const flags = many(5);
      await renderAll(chats, ...flags);
      await click(rest());

      SampleFlags.emitIn(context, "c3", ...flags.filter(t => t.id === "o2"));
      await fixture.whenStable();
      const left = [others(), rest()?.getAttribute("aria-expanded")];
      SampleFlags.emitIn(context, "c3");
      await fixture.whenStable();
      const few = [others(), rest()];
      SampleFlags.emitIn(context, "c3", ...flags.filter(t => t.chatId === "c3"));
      await fixture.whenStable();
      const again = [others().length, rest()?.getAttribute("aria-expanded")];
      fixture.componentRef.setInput("chatId", "c2");
      await fixture.whenStable();
      fixture.componentRef.setInput("chatId", "c1");
      await fixture.whenStable();

      expect([left, few, again, [others().length, rest()?.getAttribute("aria-expanded")]])
        .toEqual([[[said(5), said(3), said(2), said(1)], "true"], [[said(5), said(3), said(1)], null], [5, "true"], [3, "false"]]);
    });

    it("opens the flag's chat at its message, from the keyboard too, since each line is a button", async () => {
      await renderAll(chats, ...many(2));
      const line = Required.of(element().querySelector<HTMLButtonElement>(".elsewhere .line"));

      await click(line);

      await Wait.until(() => expect(ChatStoreService.of(context).focus()).toEqual(new MessageFocus("c3", "m-o2", 2)));
      expect([line.localName, line.tabIndex, context.openedDocuments.map(t => t.instance)]).toEqual(["button", 0, ["c3"]]);
    });

    it("previews the flag's chat on a click and keeps its tab on a double-click or with Ctrl or Cmd and Enter", async () => {
      await renderAll(chats, ...many(2));
      const line = Required.of(element().querySelector<HTMLButtonElement>(".elsewhere .line"));
      const previews = (): readonly unknown[] => context.openedDocuments.map(t => t.options?.preview);

      await userEvent.dblClick(line);
      const doubled = previews();
      line.focus();
      await userEvent.keyboard("{Control>}{Enter}{/Control}");
      await userEvent.keyboard("{Meta>}{Enter}{/Meta}");

      expect([doubled, previews().slice(2), [...new Set(context.openedDocuments.map(t => t.instance))]]).toEqual([[true, false], [false, false], ["c3"]]);
    });

    it("keeps the flag's tab on a double-click also when the first click takes the line away before the last release", async () => {
      await renderAll(chats, ...many(2));
      const line = Required.of(element().querySelector<HTMLButtonElement>(".elsewhere .line"));

      await SlowDoubleClick.onAsync(line, () => line.remove());

      expect(context.openedDocuments.map(t => [t.instance, t.options?.preview])).toEqual([["c3", true], ["c3", false]]);
    });

    it("asks for the flag's message again on the second click, wherever it lands", async () => {
      await renderAll(chats, ...many(2));
      const store = ChatStoreService.of(context);
      const asked = new MessageFocus("c3", "m-o2", 2);
      await click(element().querySelector<HTMLButtonElement>(".elsewhere .line"));
      await Wait.until(() => expect(store.focus()).toEqual(asked));
      store.focusMessage(null);

      document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 2 }));

      await Wait.until(() => expect(store.focus()).toEqual(asked));
      expect(context.openedDocuments.map(t => t.options?.preview)).toEqual([true, false]);
    });

    it("keeps Ctrl+Enter's and Cmd+Enter's own default from the page, and leaves Enter's alone", async () => {
      await renderAll(chats, ...many(1));
      const line = Required.of(element().querySelector<HTMLButtonElement>(".elsewhere .line"));

      const passed = [{ ctrlKey: true }, { metaKey: true }, {}].map(t =>
        line.dispatchEvent(new KeyboardEvent("keydown", { key: Resources.enterKey, bubbles: true, cancelable: true, ...t })));

      expect(passed).toEqual([false, false, true]);
    });

    it("scrolls an open list inside eight and a half lines, and grows no further with a large number set", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      onTestFinished(() => AppearanceFixture.reset());
      await renderAll(chats, ...many(12));
      const height = (selector: string): number => Required.of(element().querySelector(selector)).getBoundingClientRect().height;
      const row = height(".elsewhere .row");
      const closed = height(".elsewhere");
      await click(rest());
      const open = [height(".elsewhere"), Required.of(list()).scrollHeight];
      context.changeSetting(Resources.otherChatFlagsSetting, 20);
      await fixture.whenStable();

      for (const [actual, expected] of [[closed, 3 * row], [open[0], 8.5 * row], [open[1], 12 * row], [height(".elsewhere"), 8.5 * row]])
        expect(Math.abs(Number(actual) - Number(expected))).toBeLessThanOrEqual(1);
      expect(rest()).toBeNull();
    });

    it("keeps each on one line in a narrow chat, its dot and Show more in line, and tells a cut one whole in its tooltip", async () => {
      AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
      onTestFinished(() => AppearanceFixture.reset());
      const long = SampleFlags.of("o9", "The icon set needs your look before the release, the small sizes first.", "alice", "c2");
      await renderAll(chats, ...many(3), long);
      await click(rest());
      element().style.width = "18rem";
      const line = Required.of([...element().querySelectorAll<HTMLElement>(".elsewhere .line")].find(t => t.scrollWidth > t.clientWidth));
      const box = (part: Element): DOMRect => part.getBoundingClientRect();
      const row = Required.of(line.closest(".row"));
      const text = document.createRange();
      text.selectNodeContents(Required.of(element().querySelector(".elsewhere-more .nol-button-label")));

      expect([line.textContent?.trim(), getComputedStyle(line).textOverflow, box(line).right <= box(element()).right + 1])
        .toEqual([`Icon set: ${long.line}`, "ellipsis", true]);
      const dot = box(Required.of(row.querySelector(".dot")));
      AppearanceFixture.expectPixels(dot.top + dot.height / 2, box(line).top + box(line).height / 2);
      AppearanceFixture.expectPixels(text.getBoundingClientRect().left, box(line).left);
      expect(await HoverTooltip.readAsync(line)).toBe(`Icon set: ${long.line}`);
    });
  });
});
