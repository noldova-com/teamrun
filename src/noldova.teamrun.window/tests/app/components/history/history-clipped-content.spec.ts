/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ContentClip, ContentRange, DetailKind, ErrorCode, MessageContentReadParams, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { ClippedCase } from "../../../fixtures/clipped-case.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { ImagePixels } from "../../../fixtures/image-pixels.fixture";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartShifts } from "../../../fixtures/part-shifts.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WatchedPart } from "../../../fixtures/watched-part.fixture";

describe("HistoryComponent with content the runtime cut, in a part that alone holds its context, as Noldova Desktop builds one", () => {
  const paragraphs = Array.from({ length: 40 }, (_, index) => `Paragraph ${index} of the answer.`);
  const whole = paragraphs.join("\n\n");
  const cutText = new MessageDetail(0, DetailKind.Text, paragraphs.slice(0, 3).join("\n\n"), null, SampleData.timestamp, null,
    [new ContentClip(ContentClip.pathOf(["text"]), whole.length)]);
  const thought = new MessageDetail(0, DetailKind.Reasoning, cutText.text, null, SampleData.timestamp, null, cutText.clips);
  const answered = JSON.stringify(SendSteps.result("c2", [], ["Dan"]).toJson());
  const asked = SendSteps.codex(0, { chat_id: "c2", text: cutText.text }, answered);
  const sent = new MessageDetail(0, asked.kind, asked.text, asked.payload, SampleData.timestamp, null,
    [new ContentClip(ContentClip.pathOf(["payload", "servedInput", "text"]), whole.length)]);
  const picture = ImagePixels.png(48, 32, "teal");
  const diff = "@@ -1,1 +1,2 @@\n-a\n+b\n+c\n";
  const output = new MessageDetail(0, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp, null,
    [new ContentClip(ContentClip.pathOf(["text"]), 300_000)]);
  const drawn = new MessageDetail(0, DetailKind.Note, "Generated image",
    { itemType: "imageGeneration", status: "completed", savedPath: null, imageData: picture.slice(0, 40), mediaType: "image/png" }, SampleData.timestamp, null,
    [new ContentClip(ContentClip.pathOf(["payload", "imageData"]), picture.length)]);
  const changed = new MessageDetail(0, DetailKind.FileChange, "Changed files", { changes: [{ path: "a.ts", kind: "update", diff: "@@" }] },
    SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["payload", "changes", 0, "diff"]), diff.length)]);
  const cases: readonly (readonly [string, ClippedCase])[] = [
    ["a long message", new ClippedCase(cutText, whole, [], ".clipped-note", ".clipped-retry", "[data-message-id=m17] .nol-markdown-view",
      "Paragraph 39 of the answer.")],
    ["a thought", new ClippedCase(thought, whole, [".run-toggle"], ".clipped-note", ".clipped-retry", ".opened-thought", "Paragraph 39 of the answer.")],
    ["a message a reply sent", new ClippedCase(sent, whole, [".run-toggle"], ".clipped-note", ".clipped-retry", ".call-body", "Paragraph 39 of the answer.")],
    ["a tool's output", new ClippedCase(output, "> ls\nfile.txt\nmore.txt", [".run-toggle"], ".nol-tool-call-loading",
      ".nol-tool-call-load-failed button", ".nol-tool-call-output", "more.txt")],
    ["a picture", new ClippedCase(drawn, picture, [], ".clipped-note", ".clipped-retry", ".nol-teamrun-image-preview", Resources.generatedImageName)],
    ["a diff", new ClippedCase(changed, diff, [], ".clipped-note", ".clipped-retry", "nol-teamrun-edited-files .header", "+2")]
  ];
  let feed: OtherChatsFeed;

  const answerWith = (first: DeferredResponse, text: string): void => {
    const reads = [first.promise];
    feed.context.answer(MethodName.MessageContentRead, () => reads.shift() ?? new ContentRange(text, text.length, true).toJson());
  };
  const fill = (from: number, to: number): void => {
    for (let minute = from; minute < to; minute++)
      feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
  };
  const shownText = (selector: string): string => feed.all(selector).map(t => t.textContent.trim()).join("\n");
  const rest = (): Promise<void> => Wait.until(() => expect(shownText(".nol-markdown-view")).toContain("Paragraph 39 of the answer."), MarkdownWait.coldImport)
    .then(() => feed.view.settleAsync());

  beforeEach(() => {
    feed = new OtherChatsFeed("900px", "Second", true).set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  it.each(cases)("loads the rest of %s, says when that failed and why, and loads it once Retry is pressed", async (_, sample) => {
    const first = new DeferredResponse();
    answerWith(first, sample.whole);
    fill(0, 8);
    await feed.own("Go on.", 9).replyWith([sample.detail], 9).openAsync();
    for (const toggle of sample.opens)
      await feed.clickAsync(toggle);
    await Wait.until(() => expect(feed.all(sample.loading)).toHaveLength(1));
    const before = [feed.all(sample.retry).length, shownText(sample.shown).includes(sample.text)];

    first.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m17"));
    await Wait.until(() => expect(feed.all(sample.retry)).toHaveLength(1));
    const lines = [...feed.context.lines];
    await feed.clickAsync(sample.retry);
    await Wait.until(() => expect(shownText(sample.shown)).toContain(sample.text), MarkdownWait.coldImport);

    expect(before).toEqual([0, false]);
    const path = Required.of(sample.detail.clips[0]).path;
    expect(lines).toEqual([Resources.formatClippedContentUnread(MethodName.MessageContentRead, path, ErrorCode.NotFound, "Gone.")]);
    expect([feed.all(sample.retry).length, feed.all(sample.loading).length]).toEqual([0, 0]);
    expect(feed.context.count(MethodName.MessageContentRead)).toBe(2);
  });

  it.each([
    ["a thought", thought],
    ["a message a reply sent", sent]
  ])("shows the rest of %s opened on the live line of an earlier reply under the same name, and says when it couldn't be loaded", async (_, detail) => {
    const first = new DeferredResponse();
    answerWith(first, whole);
    const step = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp);
    await feed.set(Resources.showLastTextOnlySetting, true).own("Go.", 0).put(1, "m0", [step], MessageStatus.Running, 0)
      .put(2, "m1", [detail], MessageStatus.Running, 0).openAsync();
    await Wait.until(() => expect(feed.all("[data-message-id=m1] .step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(shownText(".live-step-card .clipped-note")).toBe(Resources.loadingRestLabel));

    first.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m2"));
    await Wait.until(() => expect(feed.all(".live-step-card .clipped-retry")).toHaveLength(1));
    const isWhole = shownText(".live-step-card").includes("Paragraph 39");
    await feed.clickAsync(".live-step-card .clipped-retry");
    await Wait.until(() => expect(shownText(".live-step-card")).toContain("Paragraph 39 of the answer."), MarkdownWait.coldImport);

    expect(isWhole).toBe(false);
    expect(feed.all(".clipped-note")).toEqual([]);
  });

  it("loads the rest of a long message from another chat opened on its line, says when that failed, and loads it once Retry is pressed", async () => {
    const first = new DeferredResponse();
    answerWith(first, whole);
    await feed.own("Go on.", 8).reply("On it.", 8).fromWith("Bob", [cutText], 9).openAsync();
    await feed.clickAsync(".work-open");
    await feed.clickAsync(".work-row");
    await Wait.until(() => expect(shownText(".work-body .clipped-note")).toBe(Resources.loadingRestLabel));

    first.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m3"));
    await Wait.until(() => expect(feed.all(".work-body .clipped-retry")).toHaveLength(1));
    const failed = [shownText(".work-body .clipped-note").replace(Resources.retryLabel, String.empty).trim(), shownText(".work-message").includes("Paragraph 39")];
    const [note, message] = [".work-body .clipped-note .nol-teamrun-note-line-text", ".work-message"].map(t => getComputedStyle(Required.of(feed.all(t)[0])));
    const looks = [note?.fontSize === message?.fontSize, note?.color === getComputedStyle(Required.of(feed.all(".work-row")[0])).color];
    await feed.clickAsync(".work-body .clipped-retry");
    await Wait.until(() => expect(shownText(".work-message")).toContain("Paragraph 39 of the answer."), MarkdownWait.coldImport);

    expect(failed).toEqual([Resources.formatOutputShown(Required.of(cutText).text.length, whole.length), false]);
    expect(looks).toEqual([true, true]);
    expect(feed.all(".work-body .clipped-note, .work-body .clipped-retry")).toEqual([]);
  });

  it("shows the rest of a step opened on a line once it has loaded", async () => {
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange("3 passed\nlast.txt", 17, true).toJson());
    await feed.from("Bob", "Look.", 9).replyWith([...LineSteps.timed(LineSteps.longRan, 9)], 9).cut(2, "text").own("Then?", 12).openAsync();
    await feed.clickAsync(".work-open");
    feed.all("button.work-row").at(-1)?.click();
    await Wait.until(() => expect(feed.all("button.call-row")).toHaveLength(2));
    feed.all("button.call-row").at(-1)?.click();

    await Wait.until(() => expect(shownText(".work-body")).toContain("last.txt"));
  });

  it("shows a cut picture whole once its data has loaded, and no broken picture before", async () => {
    const first = new DeferredResponse();
    answerWith(first, picture);
    await feed.own("Draw.", 9).replyWith([drawn], 9).openAsync();
    await Wait.until(() => expect(shownText(".clipped-note")).toBe(Resources.loadingRestLabel));
    const before = feed.all("nol-teamrun-image-preview").length;

    first.resolve(new ContentRange(picture, picture.length, true).toJson());
    const image = await feed.view.decodedImageAsync(() => feed.view.element());

    expect(before).toBe(0);
    expect([image.naturalWidth, image.naturalHeight, image.src]).toEqual([48, 32, `data:image/png;base64,${picture}`]);
  });

  it("loads on its own a cut picture whose prompt is cut too, says when that failed, and shows it once Retry is pressed", async () => {
    const prompt = "A teal square. ".repeat(20);
    const answers = new Map([[ContentClip.pathOf(["payload", "imageData"]), picture], [ContentClip.pathOf(["payload", "revisedPrompt"]), prompt]]);
    const mixed = new MessageDetail(0, DetailKind.Note, "Generated image",
      { itemType: "imageGeneration", status: "completed", savedPath: null, imageData: picture.slice(0, 40), mediaType: "image/png", revisedPrompt: "A teal" },
      SampleData.timestamp, null, [...answers].map(([path, text]) => new ContentClip(path, text.length)));
    const first = new DeferredResponse();
    const reads = [first.promise];
    feed.context.answer(MethodName.MessageContentRead, t => {
      const text = Required.of(answers.get(MessageContentReadParams.fromJson(t).path));
      return reads.shift() ?? new ContentRange(text, text.length, true).toJson();
    });
    await feed.own("Draw.", 9).replyWith([mixed], 9).openAsync();
    await Wait.until(() => expect(shownText(".clipped-note")).toBe(Resources.loadingRestLabel));

    first.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m1"));
    await Wait.until(() => expect(feed.all(".clipped-retry")).toHaveLength(1));
    const before = feed.all("nol-teamrun-image-preview").length;
    await feed.clickAsync(".clipped-retry");
    const image = await feed.view.decodedImageAsync(() => feed.view.element());

    expect(before).toBe(0);
    expect([image.naturalWidth, image.naturalHeight]).toEqual([48, 32]);
    expect(feed.all(".clipped-note, .clipped-retry")).toEqual([]);
  });

  it("keeps a person at the chat's end there while the rest of the last reply loads", async () => {
    const first = new DeferredResponse();
    answerWith(first, whole);
    fill(0, 8);
    await feed.own("Go on.", 9).replyWith([cutText], 9).openAsync();
    await feed.scrollToEndAsync();
    const height = feed.view.viewport()?.scrollHeight ?? 0;

    const shifts = await PartShifts.duringAsync(feed.view, [new WatchedPart("end", () => feed.all(".nol-virtual-list-rows")[0], true)], async () => {
      first.resolve(new ContentRange(whole, whole.length, true).toJson());
      await rest();
    });

    expect(shifts).toEqual(["end 0 px"]);
    expect((feed.view.viewport()?.scrollHeight ?? 0) - height).toBeGreaterThan(600);
    expect(feed.view.fromEnd()).toBeLessThan(1);
  });

  const places = [["below", "m15"], ["above", "m19"], ["that holds them", "m17"]];
  it.each(places)("keeps a person scrolled up in place while the reply %s loads its rest", async (_, read) => {
    const first = new DeferredResponse();
    answerWith(first, whole);
    fill(0, 8);
    feed.own("Go on.", 8).replyWith([cutText], 8);
    fill(9, 17);
    await feed.openAsync();
    const isDrawn = (): boolean => feed.messageIds().includes(Required.of(read));
    for (let step = 0; step < 20 && !isDrawn(); step++)
      await feed.scrollByAsync(-300);
    expect(isDrawn()).toBe(true);
    await feed.scrollToAsync(Required.of(read), 20);
    await Wait.until(() => expect(feed.context.count(MethodName.MessageContentRead)).toBe(1));
    const words = new WatchedPart("words", () => feed.all(`[data-message-id=${String(read)}] .nol-markdown-view`)[0]);

    const shifts = await PartShifts.duringAsync(feed.view, [words], async () => {
      first.resolve(new ContentRange(whole, whole.length, true).toJson());
      await rest();
    });

    expect(shifts).toEqual(["words 0 px"]);
  });

  it.each([["ends while the chat is closed", true, false], ["fails while the chat is closed", true, true], ["ends once the chat is open again", false, false]])(
    "shows the whole reply after the chat is closed and opened again when its load %s", async (_, isEndedAway, isFailed) => {
      const first = new DeferredResponse();
      answerWith(first, whole);
      fill(0, 2);
      await feed.own("Go on.", 3).replyWith([cutText], 3).openAsync();
      await Wait.until(() => expect(feed.context.count(MethodName.MessageContentRead)).toBe(1));
      const end = (): void => isFailed ? first.reject(new RefusedError("Gone.", ErrorCode.NotFound, "m5"))
        : first.resolve(new ContentRange(whole, whole.length, true).toJson());

      await feed.view.showAsync("c2");
      await Wait.until(() => expect(feed.messageIds()).toEqual([]));
      if (isEndedAway)
        end();
      await feed.view.settleAsync();
      await feed.view.showAsync("c1");
      await Wait.until(() => expect(feed.messageIds()).toContain("m5"));
      if (!isEndedAway)
        end();
      await rest();

      expect(feed.all(".clipped-note, .clipped-retry")).toEqual([]);
      expect(feed.context.count(MethodName.MessageContentRead)).toBe(isFailed ? 2 : 1);
      expect(feed.context.lines).toHaveLength(isFailed ? 1 : 0);
    });
});
