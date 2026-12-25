/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { PlanStep, PlanStepStatus, ReplyPlan } from "@noldova/teamrun.protocol";
import { DefaultTheme, MessageAuthor, MessageAuthorKind, ShellRunState, ThemeMode } from "@noldova/ui.components.angular";
import { provideMarkdown } from "@noldova/ui.components.angular/markdown";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { onTestFinished } from "vitest";

import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { CutTooltip } from "../../../fixtures/cut-tooltip.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RowSize } from "../../../fixtures/row-size.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { PlanCardComponent } from "../../../../src/app/components/plan-card/plan-card.component";
import type { IRowReveal } from "../../../../src/app/interfaces/i-row-reveal";
import { ScrollReveal } from "../../../../src/app/models/scroll-reveal";

describe("PlanCardComponent", () => {
  const plan = new ReplyPlan([new PlanStep("Read the code", PlanStepStatus.Pending, null)], null);
  let fixture: ComponentFixture<PlanCardComponent>;
  let revealed: (readonly [number, Element])[];

  const block = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const frames = async (): Promise<void> => {
    for (let index = 0; index < 3; index++)
      await new Promise(resolve => requestAnimationFrame(resolve));
  };
  const ask = (row: number | null): void => {
    fixture.componentRef.setInput("revealRow", row);
    fixture.componentRef.setInput("revealStart", new Date());
    fixture.detectChanges();
  };

  beforeEach(async () => {
    revealed = [];
    const rows: IRowReveal = { isReaderAtEnd: signal(true), moves: signal(0), revealAt: () => undefined, placeAt: () => undefined, revealPart: (index, part) => revealed.push([index, part]), holdPart: () => undefined };
    TestBed.configureTestingModule({ imports: [PlanCardComponent], providers: [{ provide: ScrollReveal.rows, useValue: rows },
      { provide: WindowPartTokens.context, useValue: SampleData.createContext() }, provideMarkdown()] });
    fixture = TestBed.createComponent(PlanCardComponent);
    fixture.componentRef.setInput("plan", plan);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  it("asks the chat list to show its block, by its reply's row, once the block has a size, not before", async () => {
    ask(5);

    expect(revealed).toEqual([]);
    await Wait.until(() => expect(revealed).toEqual([[5, block()]]));
  });

  it("is as high as the kit's row while closed, and keeps a panel's corners", () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());

    RowSize.expectHeight(block());
    RowSize.expectCorners(block(), "radius-medium");
  });

  it("asks nothing when it goes before its block has a size", async () => {
    ask(5);
    fixture.destroy();
    await frames();

    expect(revealed).toEqual([]);
  });

  it("asks nothing when the flash ends before its block has a size", async () => {
    ask(5);
    fixture.componentRef.setInput("revealStart", null);
    fixture.detectChanges();
    await frames();

    expect(revealed).toEqual([]);
  });

  it("asks nothing when it doesn't know its reply's row", async () => {
    ask(null);
    await frames();

    expect(revealed).toEqual([]);
  });

  it("draws the chat's inline terminal slot under each block its outputs name in the plan's text, across the block's width, and none without a chat", async () => {
    const blocks = (): HTMLElement[] => [...block().querySelectorAll<HTMLElement>("nol-code-block")];
    const hosts = (): HTMLElement[] => [...block().querySelectorAll<HTMLElement>("nol-teamrun-inline-terminal")];
    const rect = (target: Element | undefined): DOMRect => target?.getBoundingClientRect() ?? new DOMRect();
    fixture.componentRef.setInput("plan", new ReplyPlan([], null, "First:\n\n```bash\nls\n```\n\nThen:\n\n```bash\npwd\n```"));
    fixture.componentRef.setInput("open", true);
    fixture.componentRef.setInput("shellRunOutputs", new Set([1]));
    fixture.autoDetectChanges();
    await Wait.until(() => expect(blocks()).toHaveLength(2), MarkdownWait.coldImport);
    const unowned = hosts().length;
    fixture.componentRef.setInput("terminalOwner", "teamrun.chat/c1");
    await Wait.until(() => expect(hosts()).toHaveLength(1));

    expect(unowned).toBe(0);
    expect(rect(hosts()[0]).top).toBeGreaterThanOrEqual(rect(blocks()[1]).bottom);
    AppearanceFixture.expectPixels(rect(hosts()[0]).left, rect(blocks()[1]).left);
    AppearanceFixture.expectPixels(rect(hosts()[0]).right, rect(blocks()[1]).right);
  });

  it("names each Run in the plan's text by the state its states give, running, ended or not run", async () => {
    const runs = (): HTMLElement[] => [...block().querySelectorAll<HTMLElement>(".nol-code-block-run")];
    fixture.componentRef.setInput("plan", new ReplyPlan([], null, "```bash\nnpm test\n```\n\n```bash\nls\n```\n\n```bash\npwd\n```"));
    fixture.componentRef.setInput("open", true);
    fixture.componentRef.setInput("shellRuns", true);
    fixture.componentRef.setInput("shellRunStates", new Map([[0, ShellRunState.Running], [1, ShellRunState.Ended]]));
    fixture.autoDetectChanges();
    await Wait.until(() => expect(runs()).toHaveLength(3), MarkdownWait.coldImport);

    expect(runs().map(t => [t.getAttribute("aria-label"), t.getAttribute("aria-busy")])).toEqual([["Run bash command (running)", "true"],
      ["Run bash command again", null], ["Run bash command", null]]);
  });

  it.each([
    ["steps", plan],
    ["a text", new ReplyPlan([], null, "# Trail\n\nFix the **bridge**.")],
    ["a text and steps", new ReplyPlan([new PlanStep("Read", PlanStepStatus.Completed, null), new PlanStep("Fix", PlanStepStatus.Pending, null)], null, "Fix the **bridge**.")],
    ["a rejected text", new ReplyPlan([], null, "Fix the bridge.", true)]
  ])("copies a plan of %s as it is drawn, closed and open, with its writer and without", async (_name, shown) => {
    fixture.componentRef.setInput("plan", shown);
    fixture.autoDetectChanges();
    for (const author of [null, new MessageAuthor("ada", "Ada", MessageAuthorKind.Agent)])
      for (const time of [null, "12:00 PM"])
        for (const open of [false, true]) {
          fixture.componentRef.setInput("author", author);
          fixture.componentRef.setInput("time", time);
          fixture.componentRef.setInput("open", open);
          await fixture.whenStable();
          await Wait.until(() => expect(CopiedLine.copied(fixture)).toEqual(CopiedLine.drawn(fixture)), MarkdownWait.coldImport);
        }
  });

  it("shows its cut title and its writer's cut name whole in a tooltip", () => {
    const title = PartReads.one(block(), ".title");
    const shown = [CutTooltip.of(title), title.textContent];
    fixture.componentRef.setInput("author", new MessageAuthor("ada", "Ada", MessageAuthorKind.Agent));
    fixture.detectChanges();

    expect([shown[0] === shown[1], CutTooltip.of(PartReads.one(block(), ".byline .name"))]).toEqual([true, "Ada"]);
  });
});
