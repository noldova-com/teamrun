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
import { MethodName, type PersonFlag, PersonFlagIdParams } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { PersonFlagsComponent } from "../../../../src/app/components/person-flags/person-flags.component";
import { ChatAction } from "../../../../src/app/enums/chat-action";
import { MessageFocus } from "../../../../src/app/models/message-focus";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { PersonFlagStoreService } from "../../../../src/app/services/person-flag-store.service";
import { TeammateStatusStoreService } from "../../../../src/app/services/teammate-status-store.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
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

    expect(ChatStoreService.of(context).focus()).toEqual(new MessageFocus("c1", "m-f3", 7));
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
});
