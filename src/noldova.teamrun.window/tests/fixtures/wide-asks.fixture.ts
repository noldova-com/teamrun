/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalKind, ApprovalQuestion, DetailKind, MessageDetail, MessageStatus, QuestionOption } from "@noldova/teamrun.protocol";

import { AppAsk } from "./app-ask.fixture";
import { MarkdownWait } from "./markdown-wait.fixture";
import { Required } from "./required.fixture";
import { RequestsOfTeam } from "./requests-of-team.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";
import { WideAskKind } from "./wide-ask-kind.fixture";

export class WideAsks extends RequestsOfTeam {
  public static readonly widths: readonly number[] = [320, 700, 1400];
  public static readonly kinds: readonly WideAskKind[] = Object.values(WideAskKind);
  public static readonly results: readonly string[] = [".nol-tool-call-code", ".nol-tool-call-output", ".nol-code-block", ".reply-error"];
  private static readonly solid: string = "x".repeat(2_000);
  private static readonly lines: string = "npm run build -- --keep-photos --keep-notes --keep-everything-else\n".repeat(40);
  private static readonly cards: string = "nol-permission-card, nol-teamrun-question-card";
  private static readonly planParts: string = "nol-permission-card :is(h1, li, code, table)";
  private static readonly parts: string = [WideAsks.cards, WideAsks.planParts, ...WideAsks.results].join(", ");

  public askWide(kind: WideAskKind, minute: number, chatId: string = "org-bob", teammate: string = "Bob"): string {
    const { solid, lines } = WideAsks;
    switch (kind) {
      case WideAskKind.Lines:
        return this.askFrom(chatId, teammate, lines, minute, ApprovalKind.Command, { command: lines, reason: lines });
      case WideAskKind.File:
        return this.askFrom(chatId, teammate, `src/${solid}`, minute, ApprovalKind.FileChange,
          { path: `src/${solid}`, reason: solid });
      case WideAskKind.App:
        return this.askFrom(chatId, teammate, solid, minute, ApprovalKind.Permission,
          AppAsk.approval(AppAsk.details("ClickOnly", solid, solid)).payload);
      case WideAskKind.Question:
        return this.askFrom(chatId, teammate, solid, minute, ApprovalKind.Question, null,
          [new ApprovalQuestion("unit", solid, solid, [new QuestionOption(solid, solid), new QuestionOption("Miles", "As asked")], false, true, false)]);
      case WideAskKind.Plan:
        return this.askFrom(chatId, teammate, solid, minute, ApprovalKind.Plan,
          { plan: `# ${solid}\n\n- ${solid}\n\n\`${solid}\`\n\n| a | b |\n|---|---|\n| ${solid} | ${solid} |` });
      case WideAskKind.Command:
        return this.askFrom(chatId, teammate, solid, minute, ApprovalKind.Command,
          { command: solid, reason: solid, cwd: `/${solid}`, description: solid });
    }
  }

  public askWideHere(kind: WideAskKind, minute: number): void {
    const id = this.askWide(kind, minute, "c1", "Lead");
    this.feed.own("Please run it.", minute).replyWith([], minute, MessageStatus.AwaitingApproval);
    this.feed.change(this.feed.count() - 1, { id: `r-${id}` });
  }

  public runWide(minute: number): void {
    const { solid } = WideAsks;
    this.feed.own("Please run it.", minute).replyWith([
      new MessageDetail(0, DetailKind.Command, `> ${solid}`, { tool: "Bash", toolUseId: "b1" }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, solid, { toolUseId: "b1", isError: true }, SampleData.timestamp),
      new MessageDetail(2, DetailKind.Text, `${solid}\n\n\`\`\`sh\n${solid}\n\`\`\``, null, SampleData.timestamp),
      new MessageDetail(3, DetailKind.Error, solid, null, SampleData.timestamp)
    ], minute, MessageStatus.Failed);
  }

  public async widthAsync(width: number): Promise<void> {
    this.feed.view.element().style.width = `${width}px`;
    await this.feed.view.settleAsync();
  }

  public async openAllAsync(part: string): Promise<void> {
    const pressed = new Set<HTMLElement>();
    for (let next = this.closedIn(part, pressed); !Object.isUndefined(next); next = this.closedIn(part, pressed)) {
      pressed.add(next);
      await this.pressAsync(next);
    }
  }

  public cardsIn(part: string): readonly HTMLElement[] {
    return [...Required.of(this.feed.all(part)[0]).querySelectorAll<HTMLElement>(WideAsks.cards)].filter(t => t.clientWidth > 0);
  }

  public async spaceAboveAsync(): Promise<number> {
    Required.of(this.feed.view.viewport()).dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 10 }));
    await this.feed.view.settleAsync();
    const last = Required.of(this.feed.all("nol-teamrun-history-message").at(-1));
    return Required.of(this.row()).getBoundingClientRect().top - last.getBoundingClientRect().bottom;
  }

  public async drawnAsync(part: string): Promise<void> {
    await Wait.until(() => expect(this.feed.all(part).filter(t => t.getBoundingClientRect().width > 0), part).not.toEqual([]), MarkdownWait.coldImport);
    await this.feed.view.settleAsync();
  }

  public outside(): readonly string[] {
    const column = Required.of(this.feed.all(".nol-teamrun-composer-card")[0]).getBoundingClientRect();
    const scrollers = [Required.of(this.feed.view.viewport()), ...this.feed.all("nol-teamrun-request-out-of-sight .card")];
    const scrolled = scrollers.filter(t => t.scrollWidth > t.clientWidth);
    const wide = this.feed.all(WideAsks.parts).map(t => WideAsks.frameOf(t, scrollers)).filter(t => {
      const { left, right, width } = t.getBoundingClientRect();
      return width > 0 && (left < column.left - 1 || right > column.right + 1);
    });
    return [...scrolled, ...wide].map(t => `${t.localName} ${t.className}`);
  }

  private closedIn(part: string, pressed: ReadonlySet<HTMLElement>): HTMLElement | undefined {
    return this.feed.all(`${part} [aria-expanded=false]:not([aria-haspopup])`).find(t => !pressed.has(t));
  }

  private static frameOf(part: HTMLElement, scrollers: readonly HTMLElement[]): HTMLElement {
    for (let frame = part.parentElement; !Object.isNull(frame) && !scrollers.includes(frame); frame = frame.parentElement)
      if (getComputedStyle(frame).overflowX !== "visible")
        return frame;
    return part;
  }
}
