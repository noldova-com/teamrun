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
import { EventName, LimitPool, Message, MessageAuthor, MessageStatus, MethodName, PlanUsage, PlanWindow, PlanWindowName } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { TeammateStatusComponent } from "../../../../src/app/components/teammate-status/teammate-status.component";
import { TeammateStatus } from "../../../../src/app/enums/teammate-status";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { TeammateStatusStoreService } from "../../../../src/app/services/teammate-status-store.service";
import { ConcealedTab } from "../../../fixtures/concealed-tab.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HoverTooltip } from "../../../fixtures/hover-tooltip.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("TeammateStatusComponent", () => {
  const started = "2026-09-10T08:00:00.000Z";
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<TeammateStatusComponent>;

  const reply = (id: string, status: MessageStatus): Message =>
    new Message(id, "c1", 1, MessageAuthor.Provider, null, status, [], SampleData.provenance, started, started, null, [], "alice", "alice");
  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const dot = (): HTMLElement => {
    const found = element().querySelector<HTMLElement>(".dot");
    if (Object.isNull(found))
      throw new Error("The status has no dot.");
    return found;
  };
  const mark = (): HTMLElement => Required.of(element().querySelector<HTMLElement>(".mark"));
  const spoken = (): (string | null)[] => {
    const words = Required.of(element().querySelector(".label"));
    return [words.getAttribute("role"), words.getAttribute("aria-label")];
  };
  const label = (): string => element().querySelector(".label")?.textContent?.trim() ?? "";
  const colour = (token: string): string => {
    const probe = document.createElement("span");
    probe.style.color = `var(${token})`;
    element().append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  };
  const shown = (): string[] => [label(), getComputedStyle(dot()).borderTopColor];
  const render = async (teammateId: string, limitPools: readonly LimitPool[] = []): Promise<void> => {
    context = SampleData.createContext();
    context.answer(MethodName.ProviderKindList, () => [{ ...SampleData.codex.toJson(), limitPools: limitPools.map(t => t.toJson()) }]);
    new TeammateFixture(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(TeammateStatusComponent);
    fixture.componentRef.setInput("teammateId", teammateId);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await fixture.whenStable();
  };

  afterEach(() => {
    TeammateStatusStoreService.release(context);
    ChatStoreService.release(context);
  });

  it("says what a teammate is doing in a word after a dot of its colour, and follows each change", async () => {
    await render("alice");
    const idle = shown();
    context.emit(EventName.MessageCreated, reply("r1", MessageStatus.Running).toJson());
    await fixture.whenStable();
    const working = shown();
    context.emit(EventName.MessageUpdated, reply("r1", MessageStatus.AwaitingApproval).toJson());
    await fixture.whenStable();

    expect([idle, working, shown()]).toEqual([["Idle", colour("--nol-badge")], ["Working", colour("--nol-status-ok")],
      ["Waiting for you", colour("--nol-warning")]]);
    expect(dot().getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the dot alone when unlabelled, naming the status on it for a screen reader, and follows each change", async () => {
    await render("alice");
    fixture.componentRef.setInput("labelled", false);
    await fixture.whenStable();
    const idle = [dot().getAttribute("role"), dot().getAttribute("aria-label"), dot().getAttribute("aria-hidden"), element().querySelector(".label")];
    context.emit(EventName.MessageCreated, reply("r1", MessageStatus.Running).toJson());
    await fixture.whenStable();

    expect([idle, dot().getAttribute("aria-label"), getComputedStyle(dot()).borderTopColor])
      .toEqual([["img", "Idle", null, null], "Working", colour("--nol-status-ok")]);
  });

  it("fades a working dot to a quarter and back every 1.6 seconds in 32 steps, and holds every other dot, and a working one while motion is reduced, still", async () => {
    await render("alice");
    const idle = getComputedStyle(dot()).animationName;
    context.emit(EventName.MessageCreated, reply("r1", MessageStatus.Running).toJson());
    await fixture.whenStable();
    const style = getComputedStyle(dot());
    const effect = dot().getAnimations().at(0)?.effect;
    const keyframes = effect instanceof KeyframeEffect ? effect.getKeyframes().map(t => [t.offset, t["opacity"]]) : [];
    const timing = [style.animationDuration, style.animationTimingFunction, style.animationIterationCount, style.boxShadow];
    let reduced = "";
    try {
      await EmulatedMediaFixture.emulateAsync("prefers-reduced-motion", "reduce");
      reduced = getComputedStyle(dot()).animationName;
    }
    finally {
      await EmulatedMediaFixture.resetAsync();
    }

    expect([idle, keyframes.length, keyframes.filter(t => [0, 0.5, 1].includes(Number(t[0]))), timing, reduced])
      .toEqual(["none", 33, [[0, "1"], [0.5, "0.25"], [1, "1"]], ["1.6s", "steps(1)", "infinite", "none"], "none"]);
  });

  it("stops a working dot while its tab is hidden, though its view isn't rendered again, and pulses it once it shows", async () => {
    await render("alice");
    context.emit(EventName.MessageCreated, reply("r1", MessageStatus.Running).toJson());
    await fixture.whenStable();

    expect(ConcealedTab.motionsOf(fixture, dot)).toEqual([1, 0, 1]);
  });

  it("marks a teammate whose provider can't serve with a red ring, and says why on hover", async () => {
    await render("offline");
    await Wait.until(() => expect(label()).toBe("Can't work"));
    const style = getComputedStyle(dot());

    expect([style.borderTopColor, style.backgroundColor]).toEqual([colour("--nol-status-failed"), "rgba(0, 0, 0, 0)"]);
    expect(await HoverTooltip.readAsync(mark())).toBe("Can't workIts provider was deleted");
  });

  it("marks a used-up plan with a red ring and the time it ends, which a dot alone says on hover", async () => {
    await render("alice");
    context.emit(EventName.PlanUsageUpdated, new PlanUsage("codex", "a1", [], started, null, true, "2099-01-01T08:00:00.000Z").toJson());
    await fixture.whenStable();
    const labelled = label();
    fixture.componentRef.setInput("labelled", false);
    await fixture.whenStable();

    expect([labelled.startsWith("Usage limit until "), getComputedStyle(dot()).borderTopColor]).toEqual([true, colour("--nol-status-failed")]);
    expect(await HoverTooltip.readAsync(mark())).toBe(labelled);
  });

  it("names the few hours' limit and the pool that are used up, and a whole account's by neither", async () => {
    await render("alice", [new LimitPool("own", "Own models", String.empty)]);
    const until = "2099-01-01T08:00:00.000Z";
    const stopped = async (name: PlanWindowName, pool: string | null): Promise<string> => {
      context.emit(EventName.PlanUsageUpdated,
        new PlanUsage("codex", "a1", [new PlanWindow(name, 97, until, null, null, false, null, pool)], started, null, true, until).toJson());
      await fixture.whenStable();
      return label().split(" until ").at(0) ?? "";
    };

    expect([await stopped(PlanWindowName.FiveHour, "own"), await stopped(PlanWindowName.Weekly, "own")])
      .toEqual(["Own models 5-hour limit", "Own models limit"]);
  });

  it("says a status it is given in its own words alone, whoever's it is", async () => {
    await render("offline");
    fixture.componentRef.setInput("status", TeammateStatus.UsageLimit);
    await fixture.whenStable();

    expect([label(), ...spoken()]).toEqual(["Usage limit", null, null]);
  });

  it("is blue while a teammate has something for you, names its flags on hover, and fades while it works", async () => {
    await render("alice");
    SampleFlags.emitIn(context, "c1", SampleFlags.of("f1", "Which branch?"), SampleFlags.of("f2", "Two tests are slow."));
    await fixture.whenStable();
    const still = [...shown(), getComputedStyle(dot()).animationName];
    const heard = spoken();
    const told = await HoverTooltip.readAsync(mark());
    context.emit(EventName.MessageCreated, reply("r1", MessageStatus.Running).toJson());
    await fixture.whenStable();

    expect([still, told]).toEqual([["For you, no rush", colour("--nol-accent"), "none"], "For you, no rushWhich branch? · Two tests are slow."]);
    expect([label(), getComputedStyle(dot()).animationName === "nol-motion-pulse"]).toEqual(["For you, no rush", true]);
    expect([heard, spoken()]).toEqual([["img", "For you, no rush: Which branch? · Two tests are slow."],
      ["img", "For you, no rush, still working: Which branch? · Two tests are slow."]]);
  });

  it("names a chat's flags alone when it stands for the chat, fading while a reply of that chat runs", async () => {
    await render("");
    fixture.componentRef.setInput("status", TeammateStatus.ForYou);
    fixture.componentRef.setInput("chatId", "c1");
    fixture.componentRef.setInput("labelled", false);
    await fixture.whenStable();
    const bare = dot().getAttribute("aria-label");
    SampleFlags.emitIn(context, "c1", SampleFlags.of("f1", "Which branch?", "bob"));
    SampleFlags.emitIn(context, "c2", SampleFlags.of("f2", "Elsewhere.", "bob", "c2"));
    await fixture.whenStable();
    const told = await HoverTooltip.readAsync(mark());
    const still = getComputedStyle(dot()).animationName;
    const heard = dot().getAttribute("aria-label");
    context.emit(EventName.MessageCreated, reply("r1", MessageStatus.Running).toJson());
    await fixture.whenStable();

    expect([bare, told, still, getComputedStyle(dot()).animationName === "nol-motion-pulse"])
      .toEqual(["For you, no rush", "For you, no rushWhich branch?", "none", true]);
    expect([heard, dot().getAttribute("aria-label")]).toEqual(["For you, no rush: Which branch?", "For you, no rush, still working: Which branch?"]);
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("draws a round dot three eighths of a rem across, centred on the word and three eighths of a rem before it, and cuts a long word short", async () => {
      await render("alice");
      context.emit(EventName.MessageCreated, reply("r1", MessageStatus.AwaitingApproval).toJson());
      element().style.width = "4rem";
      await fixture.whenStable();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const text = element().querySelector<HTMLElement>(".label");
      if (Object.isNull(text))
        throw new Error("The status has no word.");
      const [box, word] = [dot().getBoundingClientRect(), text.getBoundingClientRect()];

      AppearanceFixture.expectPixels(box.width, 0.375 * rem);
      AppearanceFixture.expectPixels(box.height, 0.375 * rem);
      AppearanceFixture.expectPixels(box.left, element().getBoundingClientRect().left);
      AppearanceFixture.expectPixels(word.left - box.right, AppearanceFixture.measureLook("space-1") + AppearanceFixture.measureLook("space-half"));
      AppearanceFixture.expectPixels(box.top + box.height / 2, word.top + word.height / 2);
      AppearanceFixture.expectPixels(word.right, element().getBoundingClientRect().right);
      expect([label(), getComputedStyle(dot()).borderRadius, getComputedStyle(text).textOverflow, text.scrollWidth > text.clientWidth])
        .toEqual(["Waiting for you", "50%", "ellipsis", true]);
    });
  });
});
