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
import { WindowPartTokens } from "@noldova/desktop.window";
import { ChatScratchSize, ErrorCode, MethodName, ScratchRules, ScratchRulesRunParams } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer } from "@noldova/ui.components.angular";

import { ScratchRulesComponent } from "../../../../src/app/components/scratch-rules/scratch-rules.component";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HeldCall } from "../../../fixtures/held-call.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { ScratchChat } from "../../../fixtures/scratch-chat.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ScratchRulesComponent", () => {
  let context: FakeWindowPartContext;
  let chat: ScratchChat;
  let fixture: ComponentFixture<ScratchRulesComponent>;
  let cleanings: number;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const part = (rule: string, selector: string): HTMLElement => PartReads.one(element(), `.nol-teamrun-scratch-${rule} ${selector}`);
  const numberOf = (rule: string): HTMLInputElement => PartReads.inputOf(part(rule, "input[type=number]"));
  const planText = (): string | undefined => PartReads.text(element(), ".nol-teamrun-scratch-now .nol-teamrun-scratch-rule-text");
  const errorText = (): string | undefined => PartReads.text(element(), ".nol-teamrun-scratch-rules-error");
  const cleanNow = (): HTMLButtonElement => PartReads.buttonOf(part("now", ".nol-teamrun-scratch-clean-now"));
  const enter = (rule: string, value: string): void => {
    const field = numberOf(rule);
    field.value = value;
    field.dispatchEvent(new Event("change"));
  };
  const createAsync = async (configure: () => void = () => undefined, isReady: boolean = true): Promise<void> => {
    chat = new ScratchChat();
    context = SampleData.createContext();
    chat.answerOn(context);
    configure();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(ScratchRulesComponent);
    fixture.componentRef.setInput("isReady", isReady);
    cleanings = 0;
    fixture.componentInstance.cleaned.subscribe(() => cleanings++);
    fixture.autoDetectChanges();
    await fixture.whenStable();
  };
  const planned = (): void => {
    chat.rules = new ScratchRules(true, 30, false, 30, false);
    chat.planned = new Map([["c1", 6 * 1024 * ScratchChat.megabyte], ["c2", 3 * 1024 * ScratchChat.megabyte]]);
  };

  afterEach(() => fixture.destroy());

  it("starts with no rule chosen and nothing to clean", async () => {
    await createAsync();
    await Wait.until(() => expect(planText()).toBe(Resources.scratchNoRuleText));

    expect([...element().querySelectorAll<HTMLInputElement>("input[type=checkbox]:not([role=switch])")].map(t => t.checked)).toEqual([false, false]);
    expect([numberOf("unused").value, numberOf("limit").value]).toEqual(["30", "30"]);
    expect(PartReads.inputOf(part("automatic", "[role=switch]")).checked).toBe(false);
    expect(cleanNow().disabled).toBe(true);
  });

  it("saves each choice as it is made and says what the rules would move", async () => {
    await createAsync(() => {
      chat.planned = new Map([["c1", 1024]]);
    });
    await Wait.until(() => expect(planText()).toBe(Resources.scratchNoRuleText));

    part("unused", "input[type=checkbox]").click();
    await Wait.until(() => expect(planText()).toBe(Resources.formatScratchPlan(1, "1 KB")));
    enter("unused", "14");
    part("limit", "input[type=checkbox]").click();
    enter("limit", "50");
    part("automatic", "[role=switch]").click();

    await Wait.until(() => expect(chat.rules).toEqual(new ScratchRules(true, 14, true, 50, true)));
    await Wait.until(() => expect(cleanNow().disabled).toBe(false));
  });

  it("puts back a number that isn't whole or in its range", async () => {
    await createAsync();
    await Wait.until(() => expect(planText()).toBe(Resources.scratchNoRuleText));

    for (const value of ["0", "-3", "1.5", "", String(Resources.scratchUnusedLimit + 1)]) {
      enter("unused", value);
      expect(numberOf("unused").value).toBe("30");
    }
    enter("limit", String(Resources.scratchLimitLimit + 1));

    expect(numberOf("limit").value).toBe("30");
    await Wait.until(() => expect(context.allParametersOf(MethodName.ScratchRulesSave).length).toBe(6));
    fixture.debugElement.query(By.css(".nol-teamrun-scratch-unused input[type=number]")).triggerEventHandler("change", { target: document.createElement("div") });
    await Wait.until(() => expect(context.allParametersOf(MethodName.ScratchRulesSave).length).toBe(7));
    expect(chat.rules).toEqual(ScratchRules.usual);
  });

  it("asks what the rules would move only once the page has counted, and says when it is nothing", async () => {
    await createAsync(() => {
      chat.rules = new ScratchRules(true, 30, false, 30, false);
    }, false);
    await Wait.until(() => expect(planText()).toBe(Resources.scratchPlanningText));
    const before = context.allParametersOf(MethodName.ScratchRulesPlan).length;

    fixture.componentRef.setInput("isReady", true);
    await Wait.until(() => expect(planText()).toBe(Resources.scratchNothingPlannedText));

    expect(before).toBe(0);
    expect(cleanNow().disabled).toBe(true);
  });

  it("cleans the chats the question counted, once it is confirmed, and says so", async () => {
    await createAsync(planned);
    await Wait.until(() => expect(cleanNow().disabled).toBe(false));
    const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
    cleanNow().click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);
    const cancelled = chat.ran.length;

    cleanNow().click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(cleanings).toBe(1));

    expect(question.title).toBe("Clean 2 scratch folders?");
    expect(question.text).toContain(Resources.formatScratchPlanQuestion(2, "9 GB"));
    expect(cancelled).toBe(0);
    expect(chat.ran).toEqual([["c1", "c2"]]);
    expect(context.parametersOf(MethodName.ScratchRulesRun)).toEqual(new ScratchRulesRunParams([...chat.planned]
      .map(t => new ChatScratchSize(t[0], t[1], ScratchChat.usedAt))).toJson());
    expect(announce).toHaveBeenCalledWith(`Moved 9 GB from 2 chats to the ${Resources.trashName}.`, AnnouncementPoliteness.Polite);
    expect(errorText()).toBeUndefined();
  });

  it("changes no rule while it cleans, and says how many folders stayed", async () => {
    const held = new HeldCall();
    await createAsync(() => {
      planned();
      chat.kept = 1;
      chat.holdAsync = () => held.promise;
    });
    await Wait.until(() => expect(cleanNow().disabled).toBe(false));

    cleanNow().click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(cleanNow().disabled).toBe(true));
    const fields = [numberOf("unused").disabled, numberOf("limit").disabled];
    held.release();
    await Wait.until(() => expect(errorText()).toBe(Resources.formatScratchPlanKept(1, 2)));

    expect(fields).toEqual([true, true]);
    expect(cleanings).toBe(1);
  });

  it("reads nothing more once it closes, whether it was planning or cleaning, and counts a folder of unknown size as empty", async () => {
    await createAsync(() => {
      planned();
      context.answer(MethodName.ScratchRulesPlan, () => new Promise(() => undefined));
    });
    await Wait.until(() => expect(context.count(MethodName.ScratchRulesPlan)).toBe(1));
    fixture.destroy();
    await Wait.until(() => expect(context.cancelled.map(t => t.method)).toEqual(["teamrun.scratchRulesPlan"]));
    TestBed.resetTestingModule();

    const held = new HeldCall();
    await createAsync(() => {
      planned();
      chat.holdAsync = () => held.promise;
      context.answer(MethodName.ScratchRulesPlan, () => [new ChatScratchSize("c1", null, ScratchChat.usedAt).toJson()]);
    });
    await Wait.until(() => expect(planText()).toBe(Resources.formatScratchPlan(1, Resources.formatFileSize(0))));
    const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
    cleanNow().click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(context.count(MethodName.ScratchRulesRun)).toBe(1));
    fixture.destroy();
    held.release();
    await Wait.until(() => expect(announce).toHaveBeenCalledTimes(1));

    expect(context.count(MethodName.ScratchRulesPlan)).toBe(1);
    expect(cleanings).toBe(0);
  });

  it("says why a read, a save, a plan or a cleaning failed, and shows the rules that are kept", async () => {
    await createAsync(planned);
    await Wait.until(() => expect(cleanNow().disabled).toBe(false));
    context.refuse(MethodName.ScratchRulesRun, ErrorCode.Unavailable, "This app can't move files to the Trash.");
    cleanNow().click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(errorText()).toBe("This app can't move files to the Trash."));

    context.fail(MethodName.ScratchRulesSave, "The rules can't be saved.");
    enter("unused", "9");
    await Wait.until(() => expect(errorText()).toBe("The rules can't be saved."));
    await Wait.until(() => expect(numberOf("unused").value).toBe("30"));
    fixture.destroy();
    TestBed.resetTestingModule();

    await createAsync(() => {
      planned();
      context.fail(MethodName.ScratchRulesPlan, "The folders can't be counted.");
    });
    await Wait.until(() => expect(errorText()).toBe("The folders can't be counted."));
    fixture.destroy();
    TestBed.resetTestingModule();

    await createAsync(() => context.fail(MethodName.ScratchRulesRead, "The rules can't be read."));
    await Wait.until(() => expect(errorText()).toBe("The rules can't be read."));
    expect(element().querySelector(".nol-teamrun-scratch-rule")).toBeNull();
  });

  it("names every control and reaches each by the keyboard", async () => {
    await createAsync(planned);
    await Wait.until(() => expect(cleanNow().disabled).toBe(false));

    expect(AccessibilityFixture.expectNamed(element())).toBeGreaterThan(0);
    await AccessibilityFixture.expectKeyboardAsync(element());
    await AccessibilityFixture.expectVisibleForcedAsync(element());
  });
});
