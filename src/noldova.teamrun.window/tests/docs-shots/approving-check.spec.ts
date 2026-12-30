/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  CheckCandidate, CheckedPoint, CheckedRun, CheckedRunState, MethodName, WorkCheck, WorkCheckOptions, WorkChecksPayload, WorkCheckState
} from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { WorkCheckComponent } from "../../src/app/components/work-check/work-check.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { WorkCheckStoreService } from "../../src/app/services/work-check-store.service";

describe("the approving page's docs shots of a check", () => {
  const work = new WorkCheck("c1", "m1", "tester", "Tester", "Qwen", "Builder", WorkCheckState.Done, SampleData.timestamp, "",
    "The cart keeps its total when an item is removed.", "The old total stayed on the page.", 2, 34, 6, 2,
    [new CheckedPoint("An empty cart shows a total of 0 instead of the note.", "The design shows a 0 there, so I left it.", "src/cart.ts", 41)],
    [new CheckedRun("The build and the tests passed.", CheckedRunState.Passed, "")]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<WorkCheckComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const createAsync = async (checks: readonly WorkCheck[], width: number): Promise<void> => {
    context = SampleData.createContext()
      .answer(MethodName.TeammateList, () => [TeammateFixture.plain("tester", "Tester"), TeammateFixture.plain("reader", "Reader")].map(t => t.toJson()))
      .answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", checks, true).toJson())
      .answer(MethodName.WorkCheckRead, () => new WorkCheckOptions("m1", null, [new CheckCandidate("tester", "Tester", "Qwen", false, "p2", "qwen"),
        new CheckCandidate("reader", "Reader", "Claude Code", true, "p1", "opus")], ["npm run build", "npm test"], "k1", false).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    fixture = TestBed.createComponent(WorkCheckComponent);
    fixture.componentRef.setInput("chatId", "c1");
    fixture.componentRef.setInput("messageId", "m1");
    fixture.componentRef.setInput("writer", "Builder");
    element().style.width = `${width}px`;
    element().style.zoom = "2";
    element().style.backgroundColor = "var(--nol-panel)";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await Wait.until(() => expect(element().querySelector("button")).not.toBeNull());
  };

  afterEach(() => {
    fixture.destroy();
    WorkCheckStoreService.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows who can check a reply's work and the commands to tick, in light and dark", async () => {
    await createAsync([], 380);
    element().style.height = "330px";
    Required.of(element().querySelector("button")).click();
    await Wait.until(() => expect(document.querySelectorAll("nol-menu [nol-menu-item]")).toHaveLength(3));
    const menu = Required.of(document.querySelector<HTMLElement>(".nol-menu-pane nol-menu"));
    menu.style.transformOrigin = "top left";
    menu.style.transform = "scale(2)";

    await DocsShot.takeAsync("approving-check-list", element(), true);

    expect(document.querySelectorAll("nol-menu [nol-menu-item]")).toHaveLength(3);
  });

  it("shows a finished check with an open point and its author's answer, in light and dark", async () => {
    await createAsync([work], 704);
    await Wait.until(() => expect(element().querySelector(".since")?.textContent?.trim()).toBeTruthy());

    await DocsShot.takeAsync("approving-check-card", element());

    expect(element().textContent).toContain("Accept as it is");
  });
});
