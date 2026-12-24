/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { GitLinkReferences } from "@noldova/git.window";
import {
  Approval, ApprovalKind, ApprovalStatus, AttachmentContent, AuthStatus, DetailKind, MessageDetail, MessageStatus, MethodName, ReplyAction, ReplyPlan
} from "@noldova/teamrun.protocol";
import { LinkReference, LinkReferenceColor, LinkReferenceImage, LinkReferenceState } from "@noldova/ui.components.angular";

import { Resources } from "../../../../src/resources";
import { FakeGitLinkReferences } from "../../../fixtures/fake-git-link-references.fixture";
import { FakeLinkReferenceSource } from "../../../fixtures/fake-link-reference-source.fixture";
import { GapCase } from "../../../fixtures/gap-case.fixture";
import { ImagePixels } from "../../../fixtures/image-pixels.fixture";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { ReplyEnd } from "../../../fixtures/reply-end.fixture";
import { ReplyMoment } from "../../../fixtures/reply-moment.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SamplePages } from "../../../fixtures/sample-pages.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { VisibleText } from "../../../fixtures/visible-text.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { ZzProbe } from "../../../fixtures/zz-probe.fixture";

describe("HistoryComponent's gap after a reply's end", () => {
  const url = "https://github.com/octocat/hello-world/pull/42";
  const page = SamplePages.page("p1", "Launch checklist");
  const picture = ImagePixels.png(160, 90, "teal");
  const widePicture = ImagePixels.png(280, 60, "teal");
  const said = (sequence: number, text: string = "I checked it."): MessageDetail => SampleData.detail(sequence, DetailKind.Text, text);
  const noted = (sequence: number, text: string, payload: MessageDetail["payload"]): MessageDetail => new MessageDetail(sequence, DetailKind.Note, text, payload, SampleData.timestamp);
  const failed = (text: string, payload: MessageDetail["payload"]): MessageDetail => new MessageDetail(1, DetailKind.Error, text, payload, SampleData.timestamp);
  const wrote = (path: string): MessageDetail => new MessageDetail(0, DetailKind.FileChange, "Wrote a chart", { changes: [{ path, kind: "add" }] }, SampleData.timestamp);
  const generated = (savedPath: string | null, imageData: string | null): MessageDetail =>
    noted(1, "Generated image", { itemType: "imageGeneration", status: "completed", savedPath, imageData, mediaType: "image/png" });
  const paragraph = ".nol-markdown-paragraph";
  const frame = ".nol-teamrun-image-frame";
  const text = new ReplyEnd("a text", paragraph, [said(0)], true);
  const textsAfterPictures: readonly ReplyEnd[] = [
    new ReplyEnd("a text after a picture in a list", paragraph, [said(0, "1. Visitors rose:\n\n   ![the chart](out/chart.png)\n\nI checked it.")], true),
    new ReplyEnd("a text after a picture in a quote", paragraph, [said(0, "> Visitors rose:\n>\n> ![the chart](out/chart.png)\n\nI checked it.")], true),
    new ReplyEnd("a list's text after a picture in it", paragraph, [said(0, "1. Visitors rose:\n\n   ![the chart](out/chart.png)\n\n2. I checked it.")], true),
    new ReplyEnd("a list's text after a picture in it, without blank lines", ".nol-markdown-item", [said(0, "- ![the chart](out/chart.png)\n- I checked it.")], true)];
  const cards: readonly ReplyEnd[] = [
    new ReplyEnd("a files card", "nol-teamrun-edited-files", [JoinedFiles.edit("a.ts", "@@ -1 +1 @@\n-one\n+two\n"), said(1)]),
    new ReplyEnd("a plan", "nol-teamrun-plan-card",
      [said(0), new MessageDetail(1, DetailKind.Plan, "Tidy", new ReplyPlan([], null, "Tidy the cache first.", false, false).toJson(), SampleData.timestamp)]),
    new ReplyEnd("a link card", ".link-card", [said(0, url)]),
    new ReplyEnd("a page card", "nol-teamrun-page-card",
      [noted(0, `MCP tool teamrun/teamrun_show_page\n${JSON.stringify(page.toJson())}`, { server: "teamrun", tool: "teamrun_show_page", status: "completed" }), said(1)])];
  const picturesInText: readonly ReplyEnd[] = [
    new ReplyEnd("a picture in a list without blank lines", frame, [said(0, "- ![the chart](out/chart.png)\n- ![the other chart](out/other.png)")]),
    new ReplyEnd("a picture in a list inside a list", frame, [said(0, "- Visitors rose:\n  - ![the chart](out/chart.png)")]),
    new ReplyEnd("a bold picture in a list without blank lines", frame, [said(0, "- **![the chart](out/chart.png)**")]),
    new ReplyEnd("an emphasized picture in a numbered list without blank lines", frame, [said(0, "1. *![the chart](out/chart.png)*")]),
    new ReplyEnd("a struck picture in a list inside a list", frame, [said(0, "- Visitors rose:\n  - ~~![the chart](out/chart.png)~~")]),
    new ReplyEnd("a linked picture in a list without blank lines", frame, [said(0, "- [![the chart](out/chart.png)](https://example.com/chart)")]),
    new ReplyEnd("a picture in the text", frame, [said(0, "Visitors rose:\n\n![the chart](out/chart.png)")]),
    new ReplyEnd("a picture in a list", frame, [said(0, "1. Visitors rose:\n\n   ![the chart](out/chart.png)")]),
    new ReplyEnd("a picture in a quote", frame, [said(0, "> Visitors rose:\n>\n> ![the chart](out/chart.png)")])];
  const shownInPlace: readonly ReplyEnd[] = [
    new ReplyEnd("a generated picture's name", "figcaption", [said(0), generated(null, picture)], true),
    new ReplyEnd("a generated picture that can't be read", ".nol-teamrun-image-failed", [said(0), generated("D:\\repo\\out\\gone.png", null)], true),
    new ReplyEnd("a picture that couldn't be generated", ".reply-image-missing .reply-error-text", [said(0), generated(null, null)], true),
    new ReplyEnd("an error", ".reply-error-text", [said(0), failed("The provider's turn failed.", null)], true, MessageStatus.Failed),
    new ReplyEnd("an error with a button", ".show-providers", [said(0), failed("Codex isn't signed in.", { action: ReplyAction.SignIn })], false, MessageStatus.Failed)];
  const others: readonly ReplyEnd[] = [...shownInPlace, ...picturesInText, ...textsAfterPictures,
    new ReplyEnd("a stopped line", ".reply-stopped", [said(0), failed("Stopped: Claude reached its usage limit.", { usedUp: true, stopped: true })], true, MessageStatus.Failed),
    new ReplyEnd("a written picture's name", "figcaption", [wrote("D:\\repo\\out\\graph.png"), said(1)], true),
    new ReplyEnd("a written picture named above it", frame, [wrote("D:\\repo\\out\\graph.png"), said(1, "I saved `D:\\repo\\out\\graph.png`.")]),
    new ReplyEnd("a written picture that can't be read", ".nol-teamrun-image-failed", [wrote("D:\\repo\\out\\gone.png"), said(1)], true)];
  const asking = new ReplyEnd("a permission card", "nol-permission-card", [], false, MessageStatus.AwaitingApproval);
  const followers = new Map<string, (feed: OtherChatsFeed, minute: number) => unknown>([
    ["the line of work", (t, minute) => t.from("Bob", "Hello.", minute)],
    ["the finished line of work", (t, minute) => t.from("Bob", "Hello.", minute).put(t.count(), `m${t.count() - 1}`, LineSteps.timed(LineSteps.all, minute), MessageStatus.Completed, minute)],
    ["the line of work with a reply under it", (t, minute) => t.from("Bob", "Hello.", minute).put(t.count(), `m${t.count() - 1}`, [said(0, "Done.")], MessageStatus.Completed, minute)],
    ["another teammate's reply", (t, minute) => t.reply("Hi.", minute, "Dana")],
    ["a reply to a command that ended", (t, minute) => t.taskWake("It passed.", minute)],
    ["the person's message", (t, minute) => t.own("Thanks.", minute)],
    ["a note", (t, minute) => t.noted("wentAhead", "Bob waits.", minute, { chatId: "c2", messageId: "r9", teammateName: "Bob" })]]);
  const running = (origin: string): readonly ReplyMoment[] => [new ReplyMoment("waiting", 3, origin, [], MessageStatus.Pending),
    new ReplyMoment("running", 3, origin, [], MessageStatus.Running), new ReplyMoment("working", 3, origin, LineSteps.timed(LineSteps.all, 5), MessageStatus.Running)];
  const ownSteps = LineSteps.timed(LineSteps.ran, 1).map((t, index) => new MessageDetail(index + 5, t.kind, t.text, t.payload, t.createdAt));
  const rounding = 1.5;
  let feed: OtherChatsFeed;
  let withdraw: () => void;

  beforeEach(() => {
    const color = new LinkReferenceColor("#1A7F37", "#1A7F3724");
    const reference = new LinkReference("octocat/hello-world#42", "Pull request", new LinkReferenceImage(`data:image/png;base64,${ImagePixels.png(4, 4, "teal")}`), {
      state: new LinkReferenceState("Open", color, color), title: "Fix the greeting", location: "octocat/hello-world #42", itemHref: url,
      locationHref: "https://github.com/octocat/hello-world" });
    withdraw = GitLinkReferences.provide(new FakeGitLinkReferences(new FakeLinkReferenceSource(new Map([[url, reference]]), new Map())));
  });

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    withdraw();
    const at = performance.now();
    feed.release();
    TestBed.resetTestingModule();
    console.info(`PROBE teardown | ${(performance.now() - at).toFixed(0)}ms`);
  });

  const partGap = (size: number): number => 20 * size / 13;

  const chat = (width: string, size: number, isLastTextOnly: boolean): OtherChatsFeed => {
    feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, isLastTextOnly);
    SizedChat.paint(TextSizeCase.default.withMessage(size));
    feed.view.element().style.height = "18000px";
    feed.context.answerModule(SamplePages.list, () => [page.toJson()]);
    feed.context.answer(MethodName.ProviderList, () => [SampleData.provider.withCheck(AuthStatus.Expired, null, "1.0", SampleData.timestamp, null).toJson()]);
    feed.context.answer(MethodName.WrittenImageRead, t => JSON.stringify(t).includes("gone") ? Promise.reject(new Error("No image file."))
      : new AttachmentContent("chart.png", "image/png", 4, JSON.stringify(t).includes("wide") ? widePicture : picture).toJson());
    return feed;
  };
  const endsOf = (id: string, end: ReplyEnd): readonly HTMLElement[] =>
    feed.all(`nol-teamrun-history-message[data-message-id=${id}] ${end.edge}`).filter(t => Object.isNull(t.closest(".steered-message")));
  const isSeen = (element: Element): boolean => {
    const box = element.getBoundingClientRect();
    return box.width > 1 && box.height > 1 && element.checkVisibility({ visibilityProperty: true, opacityProperty: true })
      && Object.isNull(element.closest(".nol-message-gutter, .material-symbols-rounded"));
  };
  const gapAfter = (id: string, end: ReplyEnd): number => {
    const edge = Required.of(endsOf(id, end).at(-1));
    const bottom = end.isText ? VisibleText.edgesOf(edge).baseline : edge.getBoundingClientRect().bottom;
    const texts = document.createTreeWalker(Required.of(edge.closest("nol-virtual-list")), NodeFilter.SHOW_TEXT);
    texts.currentNode = edge;
    for (let next = texts.nextNode(); !Object.isNull(next); next = texts.nextNode()) {
      const parent = Required.of(next.parentElement);
      if (!edge.contains(next) && next.textContent?.trim() !== String.empty && isSeen(parent))
        return VisibleText.edgesOf(parent).capitals - bottom;
    }
    return Number.NaN;
  };
  const readyAsync = async (ends: ReadonlyMap<string, ReplyEnd>): Promise<void> => {
    for (const [id, end] of ends)
      await Wait.until(() => expect([id, end.name, endsOf(id, end).length > 0]).toEqual([id, end.name, true]), MarkdownWait.coldImport);
    await feed.view.settleAsync();
  };
  const add = (end: ReplyEnd, minute: number): string => {
    feed.own("Go.", minute).replyWith(end.details, minute, end.status);
    return `m${feed.count() - 1}`;
  };
  const gapsOf = (ends: ReadonlyMap<string, ReplyEnd>): readonly string[] => [...ends].map(([id, end]) => `${end.name}: ${gapAfter(id, end).toFixed(1)}`);
  const expectEven = (ends: ReadonlyMap<string, ReplyEnd>, gap: number): void => {
    const uneven = [...ends].filter(([id, end]) => !(Math.abs(gapAfter(id, end) - gap) <= rounding));

    expect(gap).toBeGreaterThan(12);
    expect({ gap: gap.toFixed(1), uneven: gapsOf(new Map(uneven)) }).toEqual({ gap: gap.toFixed(1), uneven: [] });
  };

  it.each([...followers.keys()].flatMap(t => GapCase.all.map(u => u.before(t))))(
    "is the same after every card, picture and error as after a text, before $follower, at $width and $size px, with only the last text shown: $isLastTextOnly",
    async ({ follower, width, size, isLastTextOnly }) => {
      const probe = await ZzProbe.start(`follower ${follower} ${width} ${size} ${isLastTextOnly}`);
      chat(width, size, isLastTextOnly);
      const ends = new Map<string, ReplyEnd>();
      const joins = follower === "a reply to a command that ended" || isLastTextOnly && follower === "the line of work with a reply under it";
      for (const end of [text, ...cards.filter(t => !joins || t.edge !== "nol-teamrun-edited-files"), ...others]) {
        ends.set(add(end, ends.size + 1), end);
        Required.of(followers.get(follower))(feed, ends.size);
      }
      await probe.phase("build");
      await feed.own("Go.", 20).openAsync();
      await probe.phase("open");
      await readyAsync(ends);
      await probe.phase("ready");

      const gap = gapAfter("m1", text);
      ends.delete("m1");
      expectEven(new Map([...ends].filter(([, end]) => textsAfterPictures.includes(end))), gap);
      expectEven(new Map([...ends].filter(([, end]) => !textsAfterPictures.includes(end))), follower === "a note" ? partGap(size) : gap);
      await probe.phase("measure");
      probe.end();
    });

  for (const end of [text, ...cards, ...others])
    it.each(GapCase.all)(
      `is the same after ${end.name} before the line of a reply that waits, starts and works, and doesn't move as the line opens, at $width and $size px, with only the last text shown: $isLastTextOnly`,
      async ({ width, size, isLastTextOnly }) => {
        const probe = await ZzProbe.start(`single ${end.name} ${width} ${size} ${isLastTextOnly}`);
        chat(width, size, isLastTextOnly);
        const id = add(end, 1);
        feed.from("Bob", "Hello.", 2);
        await probe.phase("build");
        await feed.openAsync();
        await probe.phase("open");
        await readyAsync(new Map([[id, end]]));
        await probe.phase("ready");
        const gaps = [gapAfter(id, end)];
        for (const moment of running(`m${feed.count() - 1}`)) {
          await feed.putAsync(moment.sequence, moment.origin, moment.details, moment.status, 2);
          gaps.push(gapAfter(id, end));
        }
        await feed.clickAsync("nol-teamrun-work-line .work-open[aria-expanded=false]");
        gaps.push(gapAfter(id, end));
        await probe.phase("moments");
        probe.end();

        expect(gaps.filter(t => !(Math.abs(t - partGap(size)) <= rounding))).toEqual([]);
      });

  it.each(GapCase.all)(
    "is the same before a message sent into the reply as before an ordinary one, at $width and $size px, with only the last text shown: $isLastTextOnly",
    async ({ width, size, isLastTextOnly }) => {
      const probe = await ZzProbe.start(`steer ${width} ${size} ${isLastTextOnly}`);
      chat(width, size, isLastTextOnly);
      const [plain, ends] = [add(text, 1), new Map<string, ReplyEnd>()];
      for (const end of [text, ...cards, ...others]) {
        const id = add(end, ends.size + 2);
        ends.set(id, end);
        feed.steer("Thanks.", ends.size + 1, id);
      }
      await probe.phase("build");
      const open = async () => {
        await feed.own("Go.", 40).openAsync();
        await probe.phase("open");
        await readyAsync(new Map(ends).set(plain, text));
        await probe.phase("ready");
      };
      if (size === 13)
        await ZzProbe.profile(`steer-open-${width}-${isLastTextOnly}`, open);
      else
        await open();

      const measure = async () => expectEven(ends, gapAfter(plain, text));
      if (width === "360px")
        await ZzProbe.profile(`steer-measure-${isLastTextOnly}`, measure);
      else
        await measure();
      await probe.phase("measure");
      probe.end();
    });

  for (const round of [1, 2, 3])
    for (const [variant, change] of [
      ["as-is", () => undefined],
      ["away", (t: HTMLElement) => Object.assign(t.style, { position: "fixed", left: "-5000px", top: "0" })],
      ["short", (t: HTMLElement) => Object.assign(t.style, { height: "6000px" })],
      ["bare", () => undefined]] as const)
      it(`variant ${variant} ${round}`, async () => {
        console.info(`PROBE cores ${navigator.hardwareConcurrency} dpr ${devicePixelRatio} view ${innerWidth}x${innerHeight} screen ${screen.width}x${screen.height}`);
        const probe = await ZzProbe.start(`variant-${variant}`);
        chat("900px", 13, true);
        change(feed.view.element());
        const [plain, ends] = [add(text, 1), new Map<string, ReplyEnd>()];
        for (const end of variant === "bare" ? [text] : [text, ...cards, ...others]) {
          const id = add(end, ends.size + 2);
          ends.set(id, end);
          feed.steer("Thanks.", ends.size + 1, id);
        }
        await probe.phase("build");
        await feed.own("Go.", 40).openAsync();
        await probe.phase("open");
        if (variant !== "short") {
          await readyAsync(new Map(ends).set(plain, text));
          await probe.phase("ready");
          expectEven(ends, gapAfter(plain, text));
          await probe.phase("measure");
        }
        probe.end();
      });

  for (const end of [text, ...cards])
    it.each(GapCase.sizes)(`keeps the line's place after ${end.name} as its running reply finishes, at $width and $size px`, async ({ width, size }) => {
      chat(width, size, false);
      const id = add(end, 1);
      feed.from("Bob", "Hello.", 2);
      const steps = LineSteps.timed(LineSteps.all, 2);
      await feed.put(3, "m2", steps, MessageStatus.Running, 2).openAsync();
      await readyAsync(new Map([[id, end]]));
      const before = gapAfter(id, end);
      await feed.putAsync(3, "m2", steps, MessageStatus.Completed, 2);

      expect(gapAfter(id, end)).toBeCloseTo(before, 1);
    });

  for (const end of [...cards, ...shownInPlace, ...picturesInText, asking])
    it.each(GapCase.sizes)(`is the same between ${end.name} and its reply's own line of steps, at $width and $size px`, async ({ width, size }) => {
      chat(width, size, false);
      feed.context.answer(MethodName.ApprovalList, () => end !== asking ? [] : [new Approval("ap1", "m1", ApprovalKind.Command, "exec", "run tests", null, SampleData.approval.options,
        ApprovalStatus.Pending, null, SampleData.timestamp, null).toJson()]);
      const id = add(end.before(ownSteps, end === asking ? end.status : picturesInText.includes(end) ? MessageStatus.Completed : MessageStatus.Running), 1);
      await feed.openAsync();
      await readyAsync(new Map([[id, end]]));

      expect(Math.abs(gapAfter(id, end) - partGap(size))).toBeLessThanOrEqual(rounding);
    });

  it.each(GapCase.sizes)("keeps a text's own gap to the reply's line of steps though a picture stands higher in the text, at $width and $size px", async ({ width, size }) => {
    chat(width, size, false);
    const ends = new Map([text, ...textsAfterPictures].map((t, index) => [add(t.before(ownSteps, MessageStatus.Completed), index + 1), t]));
    await feed.openAsync();
    await readyAsync(ends);
    const gaps = [...ends].map(([id, end]) => gapAfter(id, end));

    expect(gaps).toEqual(gaps.map(() => expect.closeTo(Required.of(gaps[0]), 0)));
  });

  it.each(GapCase.sizes.filter(t => t.width === "900px").map(t => new GapCase("360px", t.size)))("keeps one space between two rows of written pictures, with names or not readable, at $size px", async ({ width, size }) => {
    const named = ["D:\\repo\\out\\wide-1.png", "D:\\repo\\out\\wide-2.png"];
    const gone = ["D:\\repo\\out\\gone-visitors-per-month-and-country-1.png", "D:\\repo\\out\\gone-visitors-per-month-and-country-2.png"];
    const edges = "figcaption, .nol-teamrun-image-failed";
    const rows = [named, [Required.of(gone[0]), Required.of(named[1])], [Required.of(named[0]), Required.of(gone[1])], gone];
    chat(width, size, false);
    const ids = rows.map((paths, index) => add(new ReplyEnd("two written pictures", edges, [new MessageDetail(0, DetailKind.FileChange, "Wrote two charts",
      { changes: paths.map(path => ({ path, kind: "add" })) }, SampleData.timestamp), said(1, "Done.")]), index + 1));
    await feed.openAsync();
    const gaps: number[] = [];
    for (const [index, paths] of rows.entries()) {
      const previews = (): readonly HTMLElement[] => feed.all(`nol-teamrun-history-message[data-message-id=${ids[index]}] .written-images > nol-teamrun-image-preview`);
      await Wait.until(() => expect(previews().map(t => t.querySelector(edges)?.className)).toEqual(paths.map(t => named.includes(t) ? "nol-teamrun-image-caption" : "nol-teamrun-image-failed")),
        MarkdownWait.coldImport);
      await feed.view.settleAsync();
      const above = VisibleText.lastEdgesOf(Required.of(Required.of(previews()[0]).querySelector<HTMLElement>(edges)));
      gaps.push(Required.of(previews()[1]).getBoundingClientRect().top - above.baseline);
    }

    expect(gaps[0]).toBeGreaterThan(12);
    expect(gaps.filter(t => Math.abs(t - Required.of(gaps[0])) > rounding)).toEqual([]);
  });

  it.each([text, ...cards, ...others])("is the same under $name whose reply stands under an opened line of work", async end => {
    chat("900px", 13, true);
    feed.own("Go.", 0).reply("First.", 0).from("Bob", "Hello.", 1).put(3, "m2", [...LineSteps.timed(LineSteps.ran, 1).map((t, index) =>
      new MessageDetail(index, t.kind, t.text, t.payload, t.createdAt)), ...end.details.map(t => new MessageDetail(t.sequence + 5, t.kind, t.text, t.payload, t.createdAt))],
    end.status, 1).from("Bob", "One more.", 2);
    await feed.openAsync();
    await readyAsync(new Map([["m3", end]]));
    const gaps = [gapAfter("m3", end)];
    for (const button of [".name-work .activity-toggle", "nol-teamrun-work-line .work-open"]) {
      await feed.clickAsync(`${button}[aria-expanded=false]`);
      gaps.push(gapAfter("m3", end));
    }

    expect(gaps.filter(t => !(Math.abs(t - partGap(13)) <= rounding))).toEqual([]);
  });

  it("fails on purpose so the probe's log is kept", () => {
    feed = new OtherChatsFeed("900px");
    expect("kept").toBe("the log");
  });
});
