/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApplicationRef, EnvironmentInjector, createComponent } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Approval, ApprovalKind, ApprovalStatus, AttachmentContent, AttachmentInput, DetailKind, MessageAttachment, MessageDetail, MessageStatus, MethodName,
  ReplyPlan } from "@noldova/teamrun.protocol";
import { Typography, TypographyPainter } from "@noldova/ui.components.angular";

import { ComposerComponent } from "../../src/app/components/composer/composer.component";
import { Resources } from "../../src/resources";
import { ImagePixels } from "./image-pixels.fixture";
import { MarkdownWait } from "./markdown-wait.fixture";
import { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { SampleFlags } from "./sample-flags.fixture";
import { SamplePages } from "./sample-pages.fixture";
import { SendSteps } from "./send-steps.fixture";
import { SizeAudit } from "./size-audit.fixture";
import type { TextSizeCase } from "./text-size-case.fixture";
import { Wait } from "./wait.fixture";
import { WorkingGroup } from "./working-group.fixture";

export class SizedChat {
  private static readonly answer: string = "Set `EDITOR` first.\n\n## Steps\n\n- Open it\n- Save it\n\n"
    + "| Key | Value |\n| --- | --- |\n| a | `1` |\n\n```ts\nconst a = 1;\n```\n\n> Done.";
  private static readonly file: string = "notes-about-the-release-that-nobody-has-read-yet.txt";
  private static readonly shown: readonly string[] = [".nol-code-block-body", "nol-teamrun-plan-card", "nol-teamrun-page-card .title",
    "nol-teamrun-edited-files", "nol-teamrun-reply-approvals button", ".nol-teamrun-image-preview img", ".reply-error"];
  private static readonly fixedSizes: ReadonlyMap<string, string> = new Map([["--nol-pointer-target", "24px"], ["--nol-border-width", "1px"],
    ["--nol-text-label", "12px"], ["--nol-text-small", "12px"], [Resources.columnWidthProperty, `${Resources.columnWidth}rem`]]);
  private readonly isLastTextOnly: boolean;
  private readonly feed: OtherChatsFeed;
  private readonly box: HTMLElement = document.createElement("div");

  public constructor(isLastTextOnly: boolean) {
    this.isLastTextOnly = isLastTextOnly;
    const page = SamplePages.page("p1", "Launch checklist");
    const asked = new Approval("ap1", "m9", ApprovalKind.Command, "exec", "run tests", null, SampleData.approval.options, ApprovalStatus.Pending, null,
      SampleData.timestamp, null);
    this.feed = new OtherChatsFeed("640px").set(Resources.showLastTextOnlySetting, isLastTextOnly)
      .own("Please test `main`.", 0).replyWith([...SizedChat.steps(), ...SizedChat.cards(JSON.stringify(page.toJson()))], 1)
      .from("Bob", "It passes here too.", 2).reply("Good.", 2).woken(["Bob"], 3).reply("Bob is done.", 3).taskWake("All pass.", 4, "m1").own("Go on.", 5);
    this.feed.put(9, "m8", [WorkingGroup.woke, WorkingGroup.tested,
      new MessageDetail(2, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b2" }, SampleData.timestamp)], MessageStatus.AwaitingApproval, 6);
    this.feed.own("Then check the links.", 7).put(11, "m10", [SampleData.detail(0, DetailKind.Text, "Checking the links."),
      new MessageDetail(1, DetailKind.Error, "The provider's turn failed.", null, SampleData.timestamp)], MessageStatus.Failed, 8);
    this.feed.context.answer(MethodName.ApprovalList, () => [asked.toJson()])
      .answer(MethodName.WrittenImageRead, () => new AttachmentContent("r1-0.png", "image/png", 4, ImagePixels.png(1200, 800, "teal")).toJson())
      .answer(MethodName.AttachmentPrepare, t => {
        const input = AttachmentInput.fromJson(t);
        return new MessageAttachment(input.name, input.mediaType, 1, `D:/data/attachments/drafts/${input.name}`).toJson();
      });
    this.feed.context.answerModule(SamplePages.list, () => [page.toJson()]);
    SampleFlags.listIn(this.feed.context, ...["Round or square?", "Ship it today?", "Which branch?"].map((t, index) => SampleFlags.of(`f${index}`, t)));
    this.feed.view.element().style.height = "6000px";
  }

  public static paint(sizes: TextSizeCase): void {
    TypographyPainter.paint(document.documentElement, new Typography(sizes.interfaceSize, sizes.messageSize, sizes.codeSize));
  }

  public get parts(): readonly HTMLElement[] {
    return [this.feed.view.element(), this.box];
  }

  public get outputSelector(): string {
    return ".nol-tool-call-output";
  }

  public get outputScale(): number {
    return 11 / 12;
  }

  public get output(): string {
    return "3 passed";
  }

  public async openAsync(): Promise<void> {
    await this.feed.openAsync();
    for (const part of SizedChat.shown)
      await Wait.until(() => expect(this.all(part).length, part).toBeGreaterThan(0), MarkdownWait.coldImport);
    if (this.isLastTextOnly)
      await this.openClosedAsync(".activity-toggle");
    await this.openClosedAsync(".run-toggle");
    await this.openClosedAsync("button.call-row");
    await this.openClosedAsync("nol-teamrun-edited-files .header");
    await this.openClosedAsync("nol-teamrun-edited-files .name");
    await this.mountBoxAsync();
    for (const part of [this.outputSelector, ".diff", ".step-screenshot img"])
      await Wait.until(() => expect(this.all(part).length, part).toBeGreaterThan(0));
    await this.feed.view.settleAsync();
  }

  public async paintAsync(sizes: TextSizeCase): Promise<void> {
    SizedChat.paint(sizes);
    await this.feed.view.settleAsync();
  }

  public read(): readonly SizeAudit[] {
    return this.parts.map(t => SizeAudit.read(t));
  }

  public growFixedSizes(): void {
    const history = this.feed.view.element();
    history.style.width = `calc(${history.style.width} * var(--nol-message-scale))`;
    for (const part of this.parts)
      for (const [name, size] of SizedChat.fixedSizes)
        part.style.setProperty(name, `calc(${size} * var(--nol-type-scale))`);
  }

  public leaveScope(): void {
    for (const part of this.parts)
      part.classList.remove("nol-type-scope");
  }

  public all(selector: string): readonly HTMLElement[] {
    return this.parts.flatMap(t => [...t.querySelectorAll<HTMLElement>(selector)]).filter(t => t.getBoundingClientRect().height > 0);
  }

  public fontsOf(selector: string): readonly number[] {
    return this.all(selector).map(t => Number.parseFloat(getComputedStyle(t).fontSize));
  }

  public textsOf(selector: string): string {
    return this.all(selector).map(t => t.textContent).join("\n");
  }

  public release(): void {
    this.feed.release();
    this.box.remove();
  }

  private static steps(): readonly MessageDetail[] {
    return [new MessageDetail(0, DetailKind.Command, "> npm test\n3 passed", { tool: "Bash", toolUseId: "b0" }, SampleData.timestamp),
      SendSteps.call(1, "teamrun_send_message", { chat_id: "c2", text: "Please check it." }),
      SendSteps.answer(2, 1, JSON.stringify(SendSteps.result("c2", [], []).toJson())),
      new MessageDetail(3, DetailKind.Note, "mcp__teamrun__browser_screenshot", { tool: "mcp__teamrun__browser_screenshot", toolUseId: "tu-3",
        servedTool: "browser_screenshot", servedInput: {}, page: { url: "https://shop.test/cart", title: "Cart" }, storedPath: "D:\\data\\images\\r1-0.png" },
      SampleData.timestamp),
      SendSteps.answer(4, 3, String.empty)];
  }

  private static cards(page: string): readonly MessageDetail[] {
    return [new MessageDetail(5, DetailKind.Plan, "Tidy", new ReplyPlan([], null, "Tidy the cache first.", false, false).toJson(), SampleData.timestamp),
      SampleData.detail(6, DetailKind.Text, SizedChat.answer),
      new MessageDetail(7, DetailKind.Note, "Generated image", { itemType: "imageGeneration", status: "completed", savedPath: null,
        imageData: ImagePixels.png(1000, 2000, "teal"), mediaType: "image/png" }, SampleData.timestamp),
      new MessageDetail(8, DetailKind.Note, `MCP tool teamrun/teamrun_show_page\n${page}`,
        { server: "teamrun", tool: "teamrun_show_page", status: "completed" }, SampleData.timestamp),
      new MessageDetail(9, DetailKind.FileChange, "Changed files", { files: ["D:\\repo\\src.ts"], status: "completed", source: "workingTree",
        changes: [{ path: "D:\\repo\\src.ts", kind: "update", diff: "@@ -1 +1 @@\n-let a\n+let a;\n" }] }, SampleData.timestamp)];
  }

  private async openClosedAsync(selector: string): Promise<void> {
    for (const closed of this.all(`${selector}[aria-expanded=false]`))
      closed.click();
    await this.feed.view.settleAsync();
  }

  private async mountBoxAsync(): Promise<void> {
    document.body.append(this.box);
    this.box.style.width = "1100px";
    const composer = createComponent(ComposerComponent, { environmentInjector: TestBed.inject(EnvironmentInjector), hostElement: this.box });
    composer.setInput("conversationId", "c1");
    TestBed.inject(ApplicationRef).attachView(composer.hostView);
    await this.feed.view.settleAsync();
    const transfer = new DataTransfer();
    transfer.items.add(new File([Uint8Array.from(atob(ImagePixels.png(48, 32, "teal")), t => t.charCodeAt(0))], "shot.png", { type: "image/png" }));
    transfer.items.add(new File(["Notes."], SizedChat.file, { type: "text/plain" }));
    const picker = Required.of(this.box.querySelector<HTMLInputElement>('input[type="file"]'));
    picker.files = transfer.files;
    picker.dispatchEvent(new Event("change"));
    for (const part of [".nol-teamrun-composer-image img", ".nol-teamrun-composer-attachment-name", ".flags .more"])
      await Wait.until(() => expect(this.all(part).length, part).toBeGreaterThan(0));
    await this.openClosedAsync(".flags .more");
  }
}
