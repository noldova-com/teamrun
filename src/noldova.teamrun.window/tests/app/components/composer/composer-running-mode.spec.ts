/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { ChatMember, ChatMemberModeParams, ErrorCode, EventName, Message, MessageAuthor, MessageDelivery, MessageIdParams, MessageStatus, MethodName,
  ObservedSettings, Provenance, ProviderMode, ProviderModel, RequestedSettings, Teammate, WaitingMessageAddParams } from "@noldova/teamrun.protocol";
import { ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ComposerComponent } from "../../../../src/app/components/composer/composer.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ComposerDraftService } from "../../../../src/app/services/composer-draft.service";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { PlanUsageStatus } from "../../../../src/app/services/plan-usage-status";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ComposerComponent's permissions while a reply runs in another mode", () => {
  let context: FakeWindowPartContext;
  let people: TeammateFixture;
  let fixture: ComponentFixture<ComposerComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const part = (selector: string): HTMLElement => Required.of(root().querySelector<HTMLElement>(selector));
  const access = (): HTMLElement => part(".nol-teamrun-composer-access");
  const next = (): HTMLElement | null => root().querySelector<HTMLElement>(".nol-teamrun-composer-next");
  const showsNext = (): boolean => {
    const suffix = next();
    return !Object.isNull(suffix) && getComputedStyle(suffix).visibility === "visible";
  };
  const glyph = (): string | undefined => access().querySelector(".nol-teamrun-composer-glyph")?.textContent?.trim();
  const tooltip = (): string => fixture.debugElement.query(By.css(".nol-teamrun-composer-access")).injector.get(TooltipDirective).text();
  const settled = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    await fixture.whenStable();
  };
  const reply = (id: string, mode: string | null, status: MessageStatus = MessageStatus.Running, kind: string = "codex",
    teammateId: string = "alice"): Message =>
    new Message(id, "c1", 9, MessageAuthor.Provider, "m1", status, [], new Provenance("a1", new RequestedSettings(kind, "gpt-5", null, null, mode),
      new ObservedSettings(kind, "gpt-5", null, null), "s1", false), SampleData.timestamp,
      status === MessageStatus.Pending ? null : SampleData.timestamp, status === MessageStatus.Cancelled ? SampleData.timestamp : null, [], teammateId, "Alice");
  const tell = async (message: Message): Promise<void> => {
    context.emit(EventName.MessageUpdated, message.toJson());
    await settled();
  };
  const show = async (mode: string | null, width: string = "60rem", teammateIds: readonly string[] = ["alice"]): Promise<void> => {
    people.members = teammateIds.map(t => new ChatMember("c1", t, "t", null, false, mode));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: ComposerDraftService.interval, useValue: 60 * 60 * 1000 }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    fixture = TestBed.createComponent(ComposerComponent);
    root().style.width = width;
    fixture.componentRef.setInput("conversationId", "c1");
    fixture.autoDetectChanges();
    await Wait.until(() => expect(part(".nol-teamrun-composer-loading").textContent).toBe(""));
    await settled();
  };
  const menuRows = async (): Promise<readonly HTMLButtonElement[]> => {
    access().click();
    await settled();
    return [...Required.of([...document.querySelectorAll("nol-menu")].at(-1)).querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")];
  };
  const stopped = (): readonly string[] => context.allParametersOf(MethodName.MessageCancel).map(t => MessageIdParams.fromJson(t).messageId);
  const labelOf = (row: HTMLElement): string | undefined => row.querySelector(".nol-menu-item-label")?.textContent?.trim();
  const neighbours = (): readonly HTMLElement[] => [...part(".nol-teamrun-composer-bar").children]
    .filter((t): t is HTMLElement => t instanceof HTMLElement && t !== access() && !t.classList.contains("nol-teamrun-composer-space")
      && getComputedStyle(t).visibility === "visible" && getComputedStyle(t).display !== "none");
  const places = (): readonly number[] => [access().getBoundingClientRect().left,
    ...neighbours().flatMap(t => [t.getBoundingClientRect().left, t.getBoundingClientRect().width])];

  beforeEach(() => {
    document.documentElement.style.setProperty(Resources.columnWidthProperty, `${Resources.columnWidth}rem`);
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext().answer(MethodName.MessagePage, () => SampleData.page([], false, false).toJson())
      .answer(MethodName.MessageCancel, () => reply("r1", "auto", MessageStatus.Cancelled).toJson());
    people = new TeammateFixture(context);
    context.answer(MethodName.ProviderModelCatalog, () => SampleData.catalog([new ProviderModel("gpt-5", "GPT-5", "", null, true, null, true)], true, false,
      null, false, [new ProviderMode("auto", "Accept edits", "Edits files.", false, false, true),
        new ProviderMode("read-only", "Read only", "Reads files.", false, true),
        new ProviderMode("full-access", "Bypass permissions", "Never asks.", true)], "auto"));
  });

  afterEach(() => {
    fixture.destroy();
    ImageViewerService.release(context);
    PlanUsageStatus.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    document.documentElement.style.removeProperty(Resources.columnWidthProperty);
  });

  it("says that the chosen mode counts from the next reply, in which mode this one goes on, and offers to stop it", async () => {
    await show("full-access");
    await tell(reply("r1", "auto"));

    expect([showsNext(), next()?.textContent, glyph(), tooltip(), access().getAttribute("aria-label")]).toEqual([true, Resources.nextReplySuffix,
      Resources.nextReplyModeGlyph, "This reply goes on in Accept edits.", "Permissions in this chat: Bypass permissions, next reply"]);
    expect(access().querySelector(".nol-teamrun-composer-risky")).not.toBeNull();
    const row = Required.of((await menuRows()).find(t => t.classList.contains("nol-teamrun-stop-and-go-on")));
    expect(labelOf(row)).toBe("Stop this reply and go on in Bypass permissions");
    row.click();
    await Wait.until(() => expect(context.allParametersOf(MethodName.WaitingMessageAdd)).toHaveLength(1));
    const added = WaitingMessageAddParams.fromJson(context.allParametersOf(MethodName.WaitingMessageAdd)[0]);
    expect([added.delivery, added.message.text, added.message.chatId]).toEqual([MessageDelivery.Queue, Resources.goOnMessage, "c1"]);
    expect(stopped()).toEqual(["r1"]);
  });

  it.each([["ended by itself", MessageStatus.Completed, null], ["had already ended", null, ErrorCode.Conflict]])(
    "goes on with nothing when the reply %s before the stop reached it", async (_name, status, refusal) => {
    context.answer(MethodName.MessageCancel, () => {
      if (!Object.isNull(refusal))
        throw new RuntimeRequestException(refusal, "Fixture refuses");
      return reply("r1", "auto", status ?? MessageStatus.Completed).toJson();
    });
    await show("full-access");
    await tell(reply("r1", "auto"));

    Required.of((await menuRows()).find(t => t.classList.contains("nol-teamrun-stop-and-go-on"))).click();
    await Wait.until(() => expect(stopped()).toEqual(["r1"]));
    await settled();

    expect(context.allParametersOf(MethodName.WaitingMessageAdd)).toEqual([]);
  });

  it.each([
    ["the reply runs in the chosen mode", "full-access", "full-access", MessageStatus.Running, "codex", "alice"],
    ["the reply runs in the provider's own mode, the chosen one", null, null, MessageStatus.Running, "codex", "alice"],
    ["the reply hasn't started yet", "full-access", "auto", MessageStatus.Pending, "codex", "alice"],
    ["another teammate's reply runs", "full-access", "auto", MessageStatus.Running, "codex", "bob"],
    ["the reply runs on another provider", "full-access", "auto", MessageStatus.Running, "claude", "alice"],
    ["the reply's mode isn't listed", "full-access", "gone", MessageStatus.Running, "codex", "alice"]
  ])("says nothing of a next reply while %s", async (_name, chosen, running, status, kind, teammateId) => {
    await show(chosen);
    await tell(reply("r1", running, status, kind, teammateId));

    expect([next(), glyph() === Resources.nextReplyModeGlyph, tooltip()]).toEqual([null, false, Resources.chatPermissionsLabel]);
    expect((await menuRows()).some(t => t.classList.contains("nol-teamrun-stop-and-go-on"))).toBe(false);
  });

  it.each([["full-access", "auto"], ["full-access", "read-only"], ["auto", "read-only"]])(
    "shows only the chosen mode while a stricter one stops the reply that runs in %s, and after it, for %s", async (running, chosen) => {
    await show(chosen);
    await tell(reply("r1", running));
    const stopping = [next(), glyph() === Resources.nextReplyModeGlyph, tooltip()];
    const rows = await menuRows();

    await tell(reply("r1", running, MessageStatus.Cancelled));

    expect([stopping, rows.some(t => t.classList.contains("nol-teamrun-stop-and-go-on"))]).toEqual([[null, false, Resources.chatPermissionsLabel], false]);
    expect([next(), glyph() === Resources.nextReplyModeGlyph, tooltip()]).toEqual([null, false, Resources.chatPermissionsLabel]);
  });

  it("says nothing of a next reply while the running reply takes the chosen mode, before the chat has it", async () => {
    await show("auto");
    await tell(reply("r1", "auto"));
    const answered = new DeferredResponse();
    context.answer(MethodName.ChatSetMemberMode, () => answered.promise);

    Required.of((await menuRows()).find(t => labelOf(t) === "Read only")).click();
    await Wait.until(() => expect(context.allParametersOf(MethodName.ChatSetMemberMode).map(t => ChatMemberModeParams.fromJson(t).mode))
      .toEqual(["read-only"]));
    await tell(reply("r1", "read-only"));
    const during = next();
    people.members = [new ChatMember("c1", "alice", "t", null, false, "read-only")];
    answered.resolve(new ChatMember("c1", "alice", "t", null, false, "read-only").toJson());
    await Wait.until(() => expect(part(".nol-teamrun-composer-access .nol-teamrun-composer-label").textContent?.trim()).toBe("Read only"));

    expect([during, next()]).toEqual([null, null]);
  });

  it.each(["full-access", "auto"])(
    "names the next reply and stops only that recipient's running one, when the other's reply runs in %s", async bobsMode => {
    const isLeft = bobsMode === "auto";
    await show("full-access", "60rem", ["alice", "bob"]);
    await tell(reply("r1", "auto"));
    await tell(reply("r2", bobsMode, MessageStatus.Running, "codex", "bob"));
    const box = Required.of(root().querySelector("textarea"));
    box.value = "@Bob and @Alice, have a look";
    box.dispatchEvent(new Event("input"));
    await settled();
    const button = [next(), glyph(), tooltip()];

    const values: (string | undefined)[][] = [];
    const offers: (string | undefined)[] = [];
    for (const name of ["@Bob", "@Alice"]) {
      const row = Required.of((await menuRows()).find(t => labelOf(t) === name));
      values.push([name, row.querySelector(".nol-menu-item-value")?.textContent?.trim(), row.querySelector(".nol-menu-item-icon")?.textContent?.trim()]);
      row.click();
      await settled();
      offers.push(document.querySelector(".nol-teamrun-stop-and-go-on .nol-menu-item-label")?.textContent?.trim());
      if (name === "@Alice")
        Required.of(document.querySelector<HTMLButtonElement>(".nol-teamrun-stop-and-go-on")).click();
      else
        access().click();
      await settled();
    }

    expect(button).toEqual([null, Resources.unrestrictedModeGlyph, Resources.chatPermissionsLabel]);
    expect(values).toEqual([["@Bob", isLeft ? "Bypass permissions, next reply" : "Bypass permissions",
      isLeft ? Resources.nextReplyModeGlyph : Resources.unrestrictedModeGlyph],
      ["@Alice", "Bypass permissions, next reply", Resources.nextReplyModeGlyph]]);
    expect(offers).toEqual([isLeft ? "Stop this reply and go on in Bypass permissions" : undefined, "Stop this reply and go on in Bypass permissions"]);
    await Wait.until(() => expect(context.allParametersOf(MethodName.WaitingMessageAdd)
      .map(t => WaitingMessageAddParams.fromJson(t).message.responderTeammateId)).toEqual(["alice"]));
    expect(stopped()).toEqual(["r1"]);
  });

  it("saves the mode the person saw and chose, also when it is the default, which another window then changes", async () => {
    await show("full-access");
    const rows = await menuRows();
    people.teammates = people.teammates.map(t => t.id !== "alice" ? t : new Teammate(t.id, t.name, t.role, t.providerId, t.harness, t.model, t.effort,
      t.createdAt, t.updatedAt, null, "full-access"));

    Required.of(rows.find(t => labelOf(t) === "Accept edits")).click();

    await Wait.until(() => expect(context.allParametersOf(MethodName.ChatSetMemberMode).map(t => ChatMemberModeParams.fromJson(t).mode)).toEqual(["auto"]));
    await Wait.until(() => expect(part(".nol-teamrun-composer-access .nol-teamrun-composer-label").textContent?.trim()).toBe("Accept edits"));
  });

  it.each([["60rem", true], ["30rem", false], ["24rem", false], ["16rem", false]])(
    "moves no button at %s when the next reply starts in the chosen mode", async (width, hasRoom) => {
    await show("full-access", width);
    await tell(reply("r1", "auto"));
    const waiting = places();
    const shown = showsNext();
    const after = Required.of(neighbours().find(t => t.getBoundingClientRect().left > access().getBoundingClientRect().left));
    const inside = access().getBoundingClientRect().right <= after.getBoundingClientRect().left + 0.5;

    await tell(reply("r1", "full-access"));
    const started = places();

    expect([shown, inside, next(), waiting.length]).toEqual([hasRoom, true, null, started.length]);
    waiting.forEach((t, i) => AppearanceFixture.expectPixels(t, Required.of(started[i])));
  });
});
