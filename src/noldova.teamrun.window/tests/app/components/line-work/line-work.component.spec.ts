/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, MessageStatus, ReplyRetryingPayload } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { LineWorkComponent } from "../../../../src/app/components/line-work/line-work.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { EditedFilesFixture } from "../../../fixtures/edited-files.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { LineReplies } from "../../../fixtures/line-replies.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("LineWorkComponent", () => {
  const running = LineReplies.of("Ann", MessageStatus.Running, LineSteps.ran.slice(0, 2));
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let fixture: ComponentFixture<LineWorkComponent>;
  let root: HTMLElement;

  beforeEach(() => {
    AppearanceFixture.apply();
    context = SampleData.createContext();
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, BackgroundTaskStoreService.provider]
    });
    store = ChatStoreService.of(context);
    fixture = TestBed.createComponent(LineWorkComponent);
    fixture.componentRef.setInput("replies", [running]);
    fixture.componentRef.setInput("counted", []);
    fixture.autoDetectChanges();
    root = PartReads.elementOf(fixture.nativeElement);
  });

  afterEach(() => {
    fixture.destroy();
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("says what the newest running reply does, also before its first step, and that a reply waits only when none runs", async () => {
    const shown: (string | undefined)[] = [];
    for (const replies of [[running], [running, LineReplies.of("Bob", MessageStatus.Pending)], [running, LineReplies.of("Bob", MessageStatus.Running)],
      [LineReplies.of("Ann", MessageStatus.Completed, LineSteps.ran), LineReplies.of("Bob", MessageStatus.Pending)]]) {
      fixture.componentRef.setInput("replies", replies);
      await fixture.whenStable();
      shown.push(PartReads.text(root, ".work-words"));
    }

    expect(shown).toEqual(["Running a command…", "Running a command…", Resources.thinkingLabel, Resources.waitingForTurnLabel]);
    expect(root.querySelectorAll(".work-dot")).toHaveLength(1);
  });

  it("shows the text a running reply writes as it writes it, but no listed empty text, not with the live step off, and not over a stop", async () => {
    const writes = LineReplies.of("Ann", MessageStatus.Running, [...LineSteps.ran, SampleData.detail(3, DetailKind.Text, "Both links point to the release.")]);
    const shown: (string | undefined)[] = [];
    const written: boolean[] = [];
    context.changeSetting(Resources.emptyRepliesSetting, ["."]);
    ChatDetails.register(context);
    for (const replies of [[writes], [LineReplies.of("Ann", MessageStatus.Running, [...LineSteps.ran, SampleData.detail(3, DetailKind.Text, ".")])]]) {
      fixture.componentRef.setInput("replies", replies);
      await fixture.whenStable();
      shown.push(PartReads.text(root, ".work-words"));
      written.push(root.querySelector(".work-words")?.classList.contains("written") === true);
    }
    fixture.componentRef.setInput("replies", [writes]);
    context.changeSetting(Resources.showLiveStepSetting, false);
    await fixture.whenStable();
    shown.push(PartReads.text(root, ".work-words"));
    context.changeSetting(Resources.showLiveStepSetting, true);
    vi.spyOn(store, "isCancelling").mockReturnValue(true);
    fixture.componentRef.setInput("replies", [LineReplies.of("Ann", MessageStatus.Running, [...LineSteps.ran, SampleData.detail(4, DetailKind.Text, "Both")])]);
    await fixture.whenStable();
    shown.push(PartReads.text(root, ".work-words"));
    ChatDetails.release(context);

    expect([shown, written]).toEqual([["Both links point to the release.", Resources.thinkingLabel, Resources.thinkingLabel, Resources.stoppingLabel],
      [true, false]]);
  });

  it("says first that a reply stops, then that it tries again, saves a checkpoint or makes its context smaller", async () => {
    const compacting = vi.spyOn(store, "compactingReplies").mockReturnValue(new Set([running.id]));
    const saving = vi.spyOn(store, "savingCheckpointReplies").mockReturnValue(new Set([running.id]));
    const retrying = vi.spyOn(store, "retryingReplies").mockReturnValue(new Map([[running.id, new ReplyRetryingPayload(running.id, 2, 5, "Overloaded")]]));
    const cancelling = vi.spyOn(store, "isCancelling").mockReturnValue(true);
    const shown: (string | undefined)[] = [];
    for (const spied of [cancelling, retrying, saving, compacting]) {
      fixture.componentRef.setInput("replies", [LineReplies.of("Ann", MessageStatus.Running, LineSteps.ran)]);
      await fixture.whenStable();
      shown.push(PartReads.text(root, ".work-words"));
      spied.mockRestore();
    }

    expect(shown).toEqual([Resources.stoppingLabel, Resources.formatRetrying(2, 5, "Overloaded"), Resources.savingCheckpointLabel, Resources.compactingLabel]);
  });

  it("stops every reply that runs, names them when there are more than one, and shows a stop it already asked for", async () => {
    const cancel = vi.spyOn(store, "cancel").mockResolvedValue(true);
    await fixture.whenStable();
    const one = await EditedFilesFixture.tooltipOfAsync(PartReads.one(root, ".work-stop"));
    fixture.componentRef.setInput("replies", [running, LineReplies.of("Bob", MessageStatus.Running), LineReplies.of("Carol", MessageStatus.Pending)]);
    await fixture.whenStable();
    const both = await EditedFilesFixture.tooltipOfAsync(PartReads.one(root, ".work-stop"));
    PartReads.one(root, ".work-stop").click();
    const before = PartReads.one(root, ".work-stop").getAttribute("aria-disabled");
    vi.spyOn(store, "isCancelling").mockReturnValue(true);
    fixture.componentRef.setInput("replies", [running]);
    await fixture.whenStable();

    expect([one, both]).toEqual([Resources.formatStopReplies(1), `${Resources.formatStopReplies(2)}Ann and Bob`]);
    expect(cancel.mock.calls).toEqual([["ann"], ["bob"]]);
    expect([before, PartReads.one(root, ".work-stop").getAttribute("aria-disabled")]).toEqual([null, "true"]);
  });

  it("says what still runs in the replies it counts once every reply ended, with no dot and no Stop", async () => {
    vi.spyOn(TestBed.inject(BackgroundTaskStoreService), "runningCountOf").mockReturnValue(1);
    const ended = [LineReplies.of("Ann", MessageStatus.Completed, LineSteps.ran)];
    fixture.componentRef.setInput("replies", ended);
    await fixture.whenStable();
    expect(root.querySelectorAll(".nol-chip")).toHaveLength(0);
    fixture.componentRef.setInput("counted", ended);
    await fixture.whenStable();

    expect([PartReads.text(root, ".nol-chip"), root.querySelectorAll(".work-dot, .work-words, .work-stop").length]).toEqual(["1 task running", 0]);
  });

  it("presses its line's button for a click on its dot and on its words only while its line opens", async () => {
    let clicked = 0;
    const line = document.createElement("div");
    const button = line.appendChild(document.createElement("button"));
    button.setAttribute("data-nol-resizes-row", "");
    button.addEventListener("click", () => clicked++);
    const press = (): void => [".work-dot", ".work-words > span"].forEach(t => PartReads.one(root, t).click());
    await fixture.whenStable();
    press();
    const closed = [clicked, root.querySelectorAll(".opens").length];
    fixture.componentRef.setInput("line", line);
    await fixture.whenStable();
    press();

    expect([closed, clicked, root.querySelectorAll(".opens").length]).toEqual([[0, 0], 2, 2]);
  });
});
