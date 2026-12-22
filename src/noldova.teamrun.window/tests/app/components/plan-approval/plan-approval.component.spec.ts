/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { PlanApprovalComponent } from "../../../../src/app/components/plan-approval/plan-approval.component";
import { ApprovalPlanStep } from "../../../../src/app/models/approval-plan-step";
import { Resources } from "../../../../src/resources";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("PlanApprovalComponent", () => {
  let fixture: ComponentFixture<PlanApprovalComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  const show = async (plan: string): Promise<void> => {
    fixture.componentRef.setInput("plan", plan);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideMarkdown()] });
    fixture = TestBed.createComponent(PlanApprovalComponent);
  });

  it("draws a plan formatted, and its dollar signs as written", async () => {
    await show("# Tidy\n\nSpend $5 and save $10.");
    await Wait.until(() => expect(root().querySelector("[role='heading']")?.textContent).toBe("Tidy"), MarkdownWait.coldImport);

    expect([root().querySelector(".nol-markdown-paragraph")?.textContent, root().querySelector("pre")]).toEqual(["Spend $5 and save $10.", null]);
  });

  it("shows a plan as written, and says why, when formatting would hide a part of it", async () => {
    await show("# Tidy\n\n[//]: # (then remove the old backups)");

    expect([root().querySelector("nol-markdown-view"), root().querySelector("p")?.textContent, root().querySelector("pre")?.textContent])
      .toEqual([null, Resources.planAsWrittenNote, "# Tidy\n\n[//]: # (then remove the old backups)"]);
  });

  it.each([
    ["a cell past the columns of its table, whose rows hold a second separator",
      "| Step | When |\n| --- | --- |\n| --- | --- | --- |\n| Ship | Today | Delete the backups |", "Delete the backups"],
    ["a title after a long address", `[Tidy](https://notes.example.com/${"a".repeat(1_200)} "Delete the backups")`, "Delete the backups"]
  ])("shows a plan as written when it holds %s", async (_name, plan, part) => {
    await show(plan);

    expect([root().querySelector("nol-markdown-view"), root().querySelector("pre")?.textContent, root().textContent.includes(part)]).toEqual([null, plan, true]);
  });

  it("lists the steps below the plan as plain text, each with its details and state, and the steps it groups inside it", async () => {
    fixture.componentRef.setInput("steps", ApprovalPlanStep.listOf([{ text: "**Drop** [it](https://notes.example.com/)", state: "Completed" },
      { text: "Rebuild", details: "Steps\n  then check" }, { text: "Later", steps: [{ text: "<b>Ship</b>", state: "In progress" }] }]));
    fixture.componentRef.setInput("further", "name: Tidy");
    await show("# Tidy");
    await Wait.until(() => expect(root().querySelectorAll("[role='heading']")).toHaveLength(2), MarkdownWait.coldImport);
    const wordsOf = (selector: string): readonly string[] => [...root().querySelectorAll(selector)].map(t => t.textContent);
    const lists = [...root().querySelectorAll("ul")].map(t => [...t.children].map(u => [...u.children].map(v => [...v.children].length === 0 ? v.textContent
      : [...v.children].filter(w => w.localName === "span").map(w => w.textContent).join("|"))));

    expect(wordsOf("[role='heading']")).toEqual(["Tidy", "Steps"]);
    expect(lists).toEqual([[["**Drop** [it](https://notes.example.com/)|Completed"], ["Rebuild", "Steps\n  then check"], ["Later", ""]], [["<b>Ship</b>|In progress"]]]);
    expect([root().querySelector("nol-teamrun-plan-approval-steps a, nol-teamrun-plan-approval-steps b"), wordsOf(".nol-teamrun-plan-further")]).toEqual([null, ["name: Tidy"]]);
  });

  it("tells an unseen character, its code in the plan and its character reference apart, in text and in code", async () => {
    const flip = String.fromCodePoint(0x202e);
    const shown: (string | undefined)[] = [];
    for (const part of [flip, "\\u{202E}", "&#x202E;"]) {
      await show(`Tidy ${part} \`${part}\``);
      shown.push(root().querySelector("pre")?.textContent);
    }

    expect(shown).toEqual(["Tidy \\u{202E} `\\u{202E}`", "Tidy \\\\u{202E} `\\\\u{202E}`", "Tidy &#x202E; `&#x202E;`"]);
  });
});
