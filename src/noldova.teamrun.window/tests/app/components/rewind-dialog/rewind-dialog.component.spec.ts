/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { ChatRewindScope, ChatRewindParams, ChatRewindResult, DetailKind, Message, MessageAuthor, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, DialogService, DialogTokens, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import type { MockInstance } from "vitest";

import { RewindDialogComponent } from "../../../../src/app/components/rewind-dialog/rewind-dialog.component";
import { RewoundDraft } from "../../../../src/app/models/rewound-draft";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { DialogActionsFixture } from "../../../fixtures/dialog-actions.fixture";
import { DialogDescriptionFixture } from "../../../fixtures/dialog-description.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("RewindDialogComponent", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let fixture: ComponentFixture<RewindDialogComponent>;
  let closes: number;
  let draftsAtClose: (RewoundDraft | null)[];
  let announce: MockInstance<Announcer["announce"]>;
  let clock: FakeClock;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
  };
  const field = <T extends HTMLElement>(selector: string): T => {
    const found = element().querySelector<T>(selector);
    if (Object.isNull(found))
      throw new Error(`The rewind dialog shows no ${selector}.`);
    return found;
  };
  const box = (): HTMLInputElement => field<HTMLInputElement>(".nol-teamrun-restore-files input[type=checkbox]");
  const isDisabled = (input: HTMLInputElement): boolean => input.getAttribute("aria-disabled") === "true";
  const submit = async (): Promise<void> => {
    field<HTMLButtonElement>(".nol-teamrun-confirm").click();
    await settle();
  };
  const ids = (): readonly string[] => store.history()?.held.map(t => t.id) ?? [];
  const rewound = (): ChatRewindResult => new ChatRewindResult(SampleData.conversation, ["m1", "m2"], 2, true);
  const text = (): string | undefined => field(".nol-teamrun-rewind-text").textContent?.trim();
  const reason = "TeamRun can't tell every file those replies changed, so the whole folder goes back.";
  const noCopy = "TeamRun saved no copy of the files before this message.";
  const scoped = (scope: ChatRewindScope): ((t: FakeWindowPartContext) => void) => (t: FakeWindowPartContext): void => {
    t.answer(MethodName.ChatRewindScope, () => scope.toJson());
  };
  const progress = (): string | null => element().querySelector(".nol-teamrun-rewind-progress")?.textContent ?? null;
  const wholeFolder = (t: FakeWindowPartContext): void => {
    t.answer(MethodName.ChatRewindScope, () => new ChatRewindScope(reason).toJson());
  };
  const note = (): HTMLElement | null => element().querySelector<HTMLElement>(".nol-teamrun-rewind-whole-folder");
  const create = async (configure: (context: FakeWindowPartContext) => void = () => undefined, select: boolean = true,
    message: Message = SampleData.userMessage): Promise<void> => {
    context = SampleData.createContext();
    configure(context);
    clock = new FakeClock(0);
    TestBed.configureTestingModule({ providers: [{ provide: DialogTokens.titleId, useValue: "nol-teamrun-dialog-title" }, { provide: ClockService, useValue: clock }] });
    announce = vi.spyOn(TestBed.inject(Announcer), "announce");
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    if (select)
      await store.selectConversation(SampleData.conversation.id);
    fixture = TestBed.createComponent(RewindDialogComponent);
    fixture.componentRef.setInput("store", store);
    fixture.componentRef.setInput("message", message);
    closes = 0;
    draftsAtClose = [];
    fixture.componentInstance.closed.subscribe(() => {
      closes++;
      draftsAtClose.push(store.rewoundDraft());
    });
    fixture.autoDetectChanges();
    await settle();
  };

  afterEach(() => {
    ChatStoreService.release(context);
  });

  it("says what a rewind removes, restores the files by default, then rewinds from the message, closes, and only then offers the message back", async () => {
    await create(t => t.answer(MethodName.ChatRewind, () => rewound().toJson()));

    expect(element().querySelector(".nol-dialog-title")?.textContent).toBe(Resources.rewindTitle);
    expect(text()).toBe(Resources.rewindRemovedText);
    expect(field(".nol-teamrun-restore-files").textContent?.trim()).toBe(Resources.restoreFilesLabel);
    expect(box().checked).toBe(true);
    expect(field(".nol-teamrun-confirm").textContent?.trim()).toBe(Resources.rewindConfirmLabel);
    expect(ids()).toEqual(["m1", "m2"]);

    await submit();

    expect(context.parametersOf(MethodName.ChatRewind)).toEqual(new ChatRewindParams("c1", "m1", true).toJson());
    expect(ids()).toEqual([]);
    expect([closes, draftsAtClose, store.rewoundDraft()?.conversationId]).toEqual([1, [null], "c1"]);
  });

  it.each([
    { replies: 3, removed: "This removes this message and everything after it, including 3 replies." },
    { replies: 1, removed: "This removes this message and everything after it, including 1 reply." },
    { replies: 0, removed: Resources.rewindRemovedText }
  ])("says how many replies the rewind removes when it removes $replies", async ({ replies, removed }) => {
    await create(t => t.answer(MethodName.ChatRewindScope, () => new ChatRewindScope(null, replies).toJson()));

    await Wait.until(() => expect(text()).toBe(removed));
    expect(note()).toBeNull();
  });

  it.each([
    { replies: 0, removed: "Back to the first message. This removes everything from there on." },
    { replies: 1, removed: "Back to the first message. This removes everything from there on, including 1 reply." },
    { replies: 2, removed: "Back to the first message. This removes everything from there on, including 2 replies." }
  ])("says before the rewind where it goes back to for a message sent into a running reply, with $replies replies removed", async ({ replies, removed }) => {
    await create(scoped(new ChatRewindScope(null, replies, null, null, null, null, "Back to the first message.")));

    await Wait.until(() => expect(text()).toBe(removed));
    expect(field(".nol-teamrun-restore-files").textContent?.trim()).toBe(Resources.restoreFilesThereLabel);
  });

  it("removes everything from the message the rewind went back to, and offers that one back instead of the chosen one", async () => {
    await create(t => t.answer(MethodName.ChatRewind, () =>
      new ChatRewindResult(SampleData.conversation, ["m1", "m2"], null, true, null, SampleData.userMessage).toJson()), true, SampleData.reply);

    await submit();

    expect(context.parametersOf(MethodName.ChatRewind)).toEqual(new ChatRewindParams("c1", "m2", true).toJson());
    expect(ids()).toEqual([]);
    expect(store.rewoundDraft()).toEqual(RewoundDraft.of(SampleData.userMessage));
  });

  it("is described by what a rewind removes and keeps, under the title, when Rewind takes the first focus", async () => {
    await create();
    fixture.destroy();
    const reference = TestBed.inject(DialogService).open(RewindDialogComponent, ".nol-teamrun-confirm");
    reference.componentRef?.setInput("store", store);
    reference.componentRef?.setInput("message", SampleData.userMessage);

    DialogDescriptionFixture.expectDescribedBy(await DialogDescriptionFixture.focusedAsync(".nol-teamrun-confirm"),
      [Resources.rewindRemovedText]);

    await DialogDescriptionFixture.closeAsync(reference);
  });

  it.each([true, false])("says what the next reply knows when it keeps the session is %s", async keepsSession => {
    const next = keepsSession ? "The next reply still knows what was said before."
      : "The next reply starts fresh and is told what was said before; in a long chat, only the latest part.";
    await create(scoped(new ChatRewindScope(null, 2, null, keepsSession)));

    expect(text()).toBe(`This removes this message and everything after it, including 2 replies. ${next}`);
  });

  it("warns whose memory ends in place of what the rewind keeps, and says it politely once, before the files' note", async () => {
    const title = "Ana will forget this chat.";
    const lost = `${title} What Ana knew can't be found any more, so Ana starts again and gets only the latest part of the chat.`;
    await create(scoped(new ChatRewindScope(reason, 2, null, false, title, lost.slice(title.length + 1))));

    expect(text()).toBe("This removes this message and everything after it, including 2 replies.");
    expect(field(".nol-teamrun-rewind-lost-session").textContent?.trim()).toBe(lost);
    expect(field(".nol-teamrun-rewind-lost-session strong").textContent).toBe(title);
    expect(announce.mock.calls).toEqual([[`${lost} ${reason}`, AnnouncementPoliteness.Polite]]);

    box().click();
    await settle();
    box().click();
    await settle();

    expect(announce.mock.calls.slice(1)).toEqual([[reason, AnnouncementPoliteness.Polite]]);
  });

  it("turns the box off and says why when no files can go back, and rewinds without them", async () => {
    await create(t => {
      scoped(new ChatRewindScope(null, 2, noCopy))(t);
      t.answer(MethodName.ChatRewind, () => rewound().toJson());
    });

    expect([box().checked, isDisabled(box())]).toEqual([false, true]);
    expect(field(".nol-teamrun-rewind-no-files").textContent?.trim()).toBe(noCopy);
    expect(field(".nol-teamrun-rewind-no-files").classList.contains("nol-field-message-warning")).toBe(false);
    expect(note()).toBeNull();
    expect(announce.mock.calls).toEqual([[noCopy, AnnouncementPoliteness.Polite]]);

    await submit();

    expect(ChatRewindParams.fromJson(context.parametersOf(MethodName.ChatRewind)).restoreFiles).toBe(false);
    expect(closes).toBe(1);
  });

  it("says nothing about a rewind that ends within half a second", async () => {
    const answer = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatRewind, () => answer.promise));
    await submit();
    clock.advance(499);
    await settle();
    const early = progress();
    answer.resolve(rewound().toJson());
    await Wait.until(() => expect(closes).toBe(1));

    expect([early, progress(), clock.remaining, clock.running, announce.mock.calls]).toEqual([null, null, [], 0, []]);
  });

  it.each(["Restoring files…", "Rewinding…"])("says %s after half a second, adds the seconds after three, and tells a screen reader once", async words => {
    const answer = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatRewind, () => answer.promise));
    if (words === "Rewinding…")
      box().click();
    await submit();
    const lines: (string | null)[] = [];
    for (const passed of [500, 1_000, 1_000, 1_000, 9_000]) {
      clock.advance(passed);
      await settle();
      lines.push(progress());
    }

    expect(lines).toEqual([words, words, words, `${words} 3s`, `${words} 12s`]);
    expect(announce.mock.calls).toEqual([[words, AnnouncementPoliteness.Polite]]);

    answer.resolve(rewound().toJson());
    await Wait.until(() => expect(closes).toBe(1));
    await settle();

    expect([progress(), clock.running]).toEqual([null, 0]);
  });

  it("takes the words away when the rewind fails, and starts them again with the next try", async () => {
    const first = new DeferredResponse();
    const second = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatRewind, () => t.count(MethodName.ChatRewind) < 2 ? first.promise : second.promise));
    await submit();
    clock.advance(5_000);
    clock.advance(1_000);
    await settle();
    const working = progress();
    first.reject(new Error("The folder doesn't answer."));
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-dialog-error")?.textContent?.trim()).toBe("The folder doesn't answer."));
    await settle();

    expect([working, progress(), clock.running]).toEqual(["Restoring files… 6s", null, 0]);

    await submit();
    clock.advance(500);
    await settle();

    expect([progress(), element().querySelector(".nol-teamrun-dialog-error")]).toEqual(["Restoring files…", null]);
    second.resolve(rewound().toJson());
    await Wait.until(() => expect(closes).toBe(1));
  });

  it("stops its clock when the dialog goes while it rewinds", async () => {
    await create(t => t.answer(MethodName.ChatRewind, () => new DeferredResponse().promise));
    await submit();
    clock.advance(500);
    const running = clock.running;
    fixture.destroy();

    expect([running, clock.running]).toEqual([1, 0]);
  });

  it("asks for the count without the wakes' replies the chat doesn't show, also under an old saved on value of the removed Why a reply started", async () => {
    await create();
    context.changeSetting(Resources.emptyRepliesSetting, ["."]);
    ChatDetails.register(context);
    await store.readRewindScope(SampleData.userMessage);
    context.changeSetting("teamrun.showWakeReason", true);
    await store.readRewindScope(SampleData.userMessage);
    ChatDetails.release(context);

    expect(context.allParametersOf(MethodName.ChatRewindScope).map(t => ChatRewindParams.fromJson(t).emptyTexts)).toEqual([[], ["."], ["."]]);
  });

  it("says before a rewind with Restore files that it puts back the whole folder, and why, and nothing once the box is cleared", async () => {
    await create(wholeFolder);
    await Wait.until(() => expect(note()?.textContent?.trim()).toBe(reason));

    const params = ChatRewindParams.fromJson(context.parametersOf(MethodName.ChatRewindScope));
    expect(`${params.chatId} ${params.messageId} ${params.restoreFiles}`).toBe(`${SampleData.conversation.id} ${SampleData.userMessage.id} true`);
    expect(note()?.classList.contains("nol-field-message-warning")).toBe(true);

    box().click();
    await settle();

    expect(note()).toBeNull();

    box().click();
    await settle();

    expect(note()?.textContent?.trim()).toBe(reason);
  });

  it("says the whole-folder note politely each time it appears, and nothing while the box is cleared", async () => {
    await create(wholeFolder);
    await Wait.until(() => expect(announce.mock.calls).toEqual([[reason, AnnouncementPoliteness.Polite]]));

    box().click();
    await settle();

    expect(announce.mock.calls).toEqual([[reason, AnnouncementPoliteness.Polite]]);

    box().click();
    await settle();

    expect(announce.mock.calls).toEqual([[reason, AnnouncementPoliteness.Polite], [reason, AnnouncementPoliteness.Polite]]);
  });

  it("holds the dialog unstable until it knows whether a restore puts back the whole folder", async () => {
    const scope = new DeferredResponse();
    let reached: () => void = () => undefined;
    const reading = new Promise<void>(resolve => reached = resolve);
    const created = create(t => t.answer(MethodName.ChatRewindScope, () => {
      reached();
      return scope.promise;
    }));
    await reading;
    const stableWhileReading = fixture.isStable();
    scope.resolve(new ChatRewindScope(reason).toJson());
    await created;

    expect([stableWhileReading, note()?.textContent?.trim()]).toEqual([false, reason]);
  });

  it.each([
    { scope: "covers only the removed replies' files", configure: (t: FakeWindowPartContext): void => {
      t.answer(MethodName.ChatRewindScope, () => new ChatRewindScope(null).toJson());
    } },
    { scope: "can't be read", configure: (t: FakeWindowPartContext): void => {
      t.fail(MethodName.ChatRewindScope, "Core is gone.");
    } }
  ])("says nothing about the folder when the restore's scope $scope", async ({ configure }) => {
    await create(configure);
    await fixture.whenStable();

    expect(context.parametersOf(MethodName.ChatRewindScope)).toBeDefined();
    expect(note()).toBeNull();
    expect(element().querySelector("nol-field-message")).toBeNull();
    expect(announce).not.toHaveBeenCalled();
  });

  it("keeps the files as they are when the person clears the box", async () => {
    await create(t => t.answer(MethodName.ChatRewind, () => rewound().toJson()));

    box().click();
    await settle();

    expect(box().checked).toBe(false);

    await submit();

    expect(ChatRewindParams.fromJson(context.parametersOf(MethodName.ChatRewind)).restoreFiles).toBe(false);
    expect(closes).toBe(1);
  });

  it("stays open on a refusal and shows it in the dialog only, the conversation unchanged", async () => {
    await create(t => t.fail(MethodName.ChatRewind, "A reply in this conversation is in progress."));

    await submit();

    expect(field("nol-field-message").textContent?.trim()).toBe("A reply in this conversation is in progress.");
    expect(context.noticeText()).toBeNull();
    expect(ids()).toEqual(["m1", "m2"]);
    expect([closes, store.rewoundDraft()]).toEqual([0, null]);
    expect(field<HTMLButtonElement>(".nol-teamrun-confirm").disabled).toBe(false);
  });

  it("rewinds the message's own conversation, whichever conversation is selected", async () => {
    const elsewhere = new Message("m9", "c2", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "there")], null,
      SampleData.timestamp, null, SampleData.timestamp);
    await create(t => t.answer(MethodName.ChatRewind, () => rewound().toJson()), false, elsewhere);

    await submit();

    expect(context.parametersOf(MethodName.ChatRewind)).toEqual(new ChatRewindParams("c2", "m9", true).toJson());
    expect(closes).toBe(1);
  });

  it("clears an earlier refusal when the person tries again", async () => {
    let refuse = true;
    await create(t => t.answer(MethodName.ChatRewind, () => {
      if (refuse)
        throw new Error("A reply in this conversation is in progress.");
      return rewound().toJson();
    }));
    await submit();

    expect(element().querySelector("nol-field-message")).not.toBeNull();

    refuse = false;
    await submit();

    expect(element().querySelector("nol-field-message")).toBeNull();
    expect(closes).toBe(1);
  });

  it("closes from Cancel or Escape, but not while it rewinds, with its controls held", async () => {
    const answer = new DeferredResponse();
    await create(t => t.answer(MethodName.ChatRewind, () => answer.promise));
    const dialog = fixture.debugElement.query(By.css("nol-dialog"));

    expect(field(".nol-teamrun-cancel").textContent?.trim()).toBe("Cancel");
    field<HTMLButtonElement>(".nol-teamrun-cancel").click();
    dialog.triggerEventHandler("dismissed");

    expect(closes).toBe(2);

    field<HTMLFormElement>("form").requestSubmit();
    await fixture.whenStable();
    field<HTMLFormElement>("form").requestSubmit();
    dialog.triggerEventHandler("dismissed");
    await fixture.whenStable();

    expect(field<HTMLButtonElement>(".nol-teamrun-confirm").disabled).toBe(true);
    expect(field<HTMLButtonElement>(".nol-teamrun-cancel").disabled).toBe(true);
    expect(isDisabled(box())).toBe(true);
    expect(context.count(MethodName.ChatRewind)).toBe(1);
    expect(closes).toBe(2);

    answer.resolve(rewound().toJson());

    await Wait.until(() => expect(closes).toBe(3));
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    const space = (step: number): number => AppearanceFixture.measureLook(`space-${step}`);
    const rect = (target: Element): DOMRect => target.getBoundingClientRect();

    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("writes the text in the muted colour and the box's label in the text colour", async () => {
      await create();
      const colourOf = (token: string): string => {
        const probe = document.createElement("span");
        probe.style.color = `var(--nol-${token})`;
        element().append(probe);
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      };

      expect(getComputedStyle(field(".nol-teamrun-rewind-text")).color).toBe(colourOf("text-muted"));
      expect(getComputedStyle(field(".nol-teamrun-restore-files .nol-checkbox-text")).color).toBe(colourOf("text"));
    });

    it("puts the box a form gap under the text, and a refusal below them a step away, each from the form's start edge", async () => {
      await create(t => t.fail(MethodName.ChatRewind, "A reply in this conversation is in progress."));
      await submit();
      const form = rect(field("form"));
      const text = rect(field(".nol-teamrun-rewind-text"));
      const restore = rect(field(".nol-teamrun-restore-files"));
      const choice = rect(field(".nol-teamrun-rewind-choice"));
      const refusal = rect(field("nol-field-message"));

      AppearanceFixture.expectPixels(text.top, form.top);
      AppearanceFixture.expectPixels(restore.top - text.bottom, space(3));
      AppearanceFixture.expectPixels(restore.bottom, choice.bottom);
      AppearanceFixture.expectPixels(refusal.top - choice.bottom, space(3) + space(1));
      AppearanceFixture.expectPixels(refusal.bottom, form.bottom);
      for (const part of [text, restore, refusal])
        AppearanceFixture.expectPixels(part.left, form.left);
      expect(text.right).toBeLessThanOrEqual(form.right + 0.5);
      expect(restore.right).toBeLessThanOrEqual(form.right + 0.5);
    });

    it("puts the whole-folder note in the warning colour a step under the box, from the form's start edge and within its end", async () => {
      await create(wholeFolder);
      await Wait.until(() => expect(note()).not.toBeNull());
      const probe = document.createElement("span");
      probe.style.color = "var(--nol-warning)";
      element().append(probe);
      const warning = getComputedStyle(probe).color;
      probe.remove();
      const form = rect(field("form"));
      const restore = rect(field(".nol-teamrun-restore-files"));
      const choice = rect(field(".nol-teamrun-rewind-choice"));
      const whole = rect(field(".nol-teamrun-rewind-whole-folder"));

      AppearanceFixture.expectPixels(whole.top - restore.bottom, space(3) + space(1));
      AppearanceFixture.expectPixels(whole.left, form.left);
      AppearanceFixture.expectPixels(whole.bottom, choice.bottom);
      expect(whole.right).toBeLessThanOrEqual(form.right + 0.5);
      expect(whole.height).toBeGreaterThan(0);
      expect(getComputedStyle(field(".nol-teamrun-rewind-whole-folder")).color).toBe(warning);
    });

    it("puts why the box is off under it like the warning, in the muted colour", async () => {
      await create(scoped(new ChatRewindScope(null, 2, noCopy)));
      const form = rect(field("form"));
      const restore = rect(field(".nol-teamrun-restore-files"));
      const why = rect(field(".nol-teamrun-rewind-no-files"));

      AppearanceFixture.expectPixels(why.top - restore.bottom, space(3) + space(1));
      AppearanceFixture.expectPixels(why.left, form.left);
      expect(why.right).toBeLessThanOrEqual(form.right + 0.5);
      expect(getComputedStyle(field(".nol-teamrun-rewind-no-files")).color).toBe(getComputedStyle(field(".nol-teamrun-rewind-text")).color);
    });

    it("puts the words of its work at the start of the buttons' row, in the muted colour, and moves no button", async () => {
      await create(t => t.answer(MethodName.ChatRewind, () => new DeferredResponse().promise));
      const places = (): readonly number[] => [".nol-teamrun-cancel", ".nol-teamrun-confirm"].map(t => rect(field(t))).flatMap(t => [t.left, t.top, t.bottom]);
      const before = places();
      const height = rect(field("nol-dialog")).height;
      await submit();
      clock.advance(500);
      clock.advance(12_000);
      await settle();
      const words = rect(field(".nol-teamrun-rewind-progress"));

      expect(progress()).toBe("Restoring files… 12s");
      expect(places()).toEqual(before);
      AppearanceFixture.expectPixels(rect(field("nol-dialog")).height, height);
      expect(words.right).toBeLessThanOrEqual(rect(field(".nol-teamrun-cancel")).left);
      expect(words.left).toBeLessThan(rect(field(".nol-teamrun-cancel")).left - 50);
      expect(getComputedStyle(field(".nol-teamrun-rewind-progress")).color).toBe(getComputedStyle(field(".nol-teamrun-rewind-text")).color);
    });

    it("puts Close as a text button before Rewind, half a rem apart, with Rewind at the end of the actions", async () => {
      await create();

      DialogActionsFixture.expectCloseThenPrimary(element(), ".nol-teamrun-confirm");
    });
  });

  describe("under forced colours and at 200% zoom", () => {
    it("keeps every control, state and focus ring in the rewind dialog visible under forced colours", async () => {
      await create();
      await AccessibilityFixture.expectVisibleForcedAsync(element());
      expect(AccessibilityFixture.popups(element())).toBeGreaterThan(0);
    });

    it("neither cuts, crosses nor loses a control in the rewind dialog at 200% zoom", async () => {
      await create();
      await AccessibilityFixture.expectFitsZoomedAsync(element(), settle);
    });
  });

  describe("by keyboard and screen reader", () => {
    it("reaches every control in the rewind dialog by keyboard, with a visible ring", async () => {
      await create();
      expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
    });

    it("names every control, dialog, list and image in the rewind dialog", async () => {
      await create();
      expect(AccessibilityFixture.expectNamed(element())).toBeGreaterThan(0);
    });
  });
});
