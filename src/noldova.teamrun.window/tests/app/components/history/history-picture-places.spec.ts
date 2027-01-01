/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { DetailKind, MessageAttachment, MessageDetail, MethodName, PictureSize, ShownSize } from "@noldova/teamrun.protocol";

import { ImageDimensions } from "../../../../src/app/models/image-dimensions";
import { ImageViewerService } from "../../../../src/app/services/image-viewer.service";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { DensePicture } from "../../../fixtures/dense-picture.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with pictures that are still being decoded", () => {
  let feed: OtherChatsFeed;
  let decodes: Promise<HTMLImageElement | null>[];

  const followDecodes = (begin: Promise<unknown>): void => {
    const decode = ImageViewerService.decodeAsync.bind(ImageViewerService);
    vi.spyOn(ImageViewerService, "decodeAsync").mockImplementation(url => {
      const decoded = begin.then(() => decode(url));
      decodes.push(decoded);
      return decoded;
    });
  };

  const holdDecodes = (): DeferredResponse => {
    const released = new DeferredResponse();
    onTestFinished(() => released.resolve(null));
    followDecodes(released.promise);
    return released;
  };

  const drawnAsync = async (count: number): Promise<void> => {
    await Wait.until(() => expect(decodes.length).toBeGreaterThanOrEqual(count));
    await Promise.all(decodes);
    await Wait.until(() => expect(feed.all(".nol-teamrun-image")).toHaveLength(count));
  };

  const places = (): string[] => [...feed.all(".nol-teamrun-image-frame"), ...feed.all(".nol-markdown-paragraph")].map(t => {
    const { top, width, height } = t.getBoundingClientRect();
    return `${t.getAttribute("aria-label") ?? t.textContent.trim()}: ${[top, width, height].map(u => Math.round(u * 10) / 10).join(" ")}`;
  });

  beforeEach(() => {
    decodes = [];
    feed = new OtherChatsFeed();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    ImageViewerService.release(feed.context);
    feed.release();
  });

  it("gives an attached, a linked, a generated and an inline picture its place in a chat opened fresh, so no row moves once they are drawn", async () => {
    const data = DensePicture.png(DensePicture.canvas(240, 120), 144);
    const released = holdDecodes();
    const share = (): JsonValue => feed.context.share(`data:image/png;base64,${data}`, new ImageDimensions(120, 60));
    feed.context.answer(MethodName.AttachmentShare, share).answer(MethodName.WrittenImageShare, share);
    feed.view.element().style.height = "1600px";
    feed.ownWith("Compare these.", 0, [new MessageAttachment("mine.png", "image/png", 12, "D:\\data\\attachments\\c1\\mine.png")])
      .reply("The linked one:\n\n![Linked](D:\\repo\\linked.png)\n\nIt is done.", 1)
      .replyWith([new MessageDetail(0, DetailKind.Note, "Generated image (completed): D:\\repo\\sun.png",
        { itemType: "imageGeneration", status: "completed", savedPath: "D:\\repo\\sun.png", storedPath: "D:\\data\\images\\sun.png", imageData: null,
          mediaType: "image/png" }, SampleData.timestamp), SampleData.detail(1, DetailKind.Text, "That is the sun.")], 2)
      .own("And inline?", 3)
      .reply(`Inline:\n\n![Inline](data:image/png;base64,${data})\n\nThat is all.`, 4);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".nol-teamrun-image-frame")).toHaveLength(4), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    const before = places();
    const drawnBefore = feed.all(".nol-teamrun-image").length;

    released.resolve(null);
    await drawnAsync(4);
    await feed.view.settleAsync();

    expect(drawnBefore).toBe(0);
    expect(places()).toEqual(before);
  });

  it("gives an attached, a generated, a linked, a written and a saved picture with a stored size its place before its share is answered, so no row moves once it is drawn", async () => {
    const data = DensePicture.png(DensePicture.canvas(240, 120), 144);
    const released = new DeferredResponse();
    onTestFinished(() => released.resolve(null));
    followDecodes(Promise.resolve());
    const share = async (): Promise<JsonValue> => {
      await released.promise;
      return feed.context.share(`data:image/png;base64,${data}`, new ImageDimensions(120, 60));
    };
    feed.context.answer(MethodName.AttachmentShare, share).answer(MethodName.WrittenImageShare, share);
    feed.view.element().style.height = "1600px";
    feed.ownWith("Draw it like this.", 0, [new MessageAttachment("mine.png", "image/png", 12, "D:\\data\\attachments\\c1\\mine.png", 240, 120, new ShownSize(120, 60))])
      .replyWith([new MessageDetail(0, DetailKind.Note, "Generated image (completed): D:\\repo\\sun.png",
        { itemType: "imageGeneration", status: "completed", savedPath: "D:\\repo\\sun.png", storedPath: "D:\\data\\images\\sun.png", shownWidth: 120, shownHeight: 60,
          imageData: null, mediaType: "image/png" }, SampleData.timestamp), SampleData.detail(1, DetailKind.Text, "That is the sun.")], 1)
      .own("And these?", 2)
      .replyWith([new MessageDetail(0, DetailKind.FileChange, "Wrote it", { changes: [{ path: "D:\\repo\\wrote.png", kind: "add" }], status: "completed" },
        SampleData.timestamp), new MessageDetail(1, DetailKind.Note, "Generated image (completed): D:\\repo\\saved.png",
        { itemType: "imageGeneration", status: "completed", savedPath: "D:\\repo\\saved.png", imageData: null, mediaType: "image/png" }, SampleData.timestamp),
      SampleData.detail(2, DetailKind.Text, "The linked one:\n\n![Linked](D:\\repo\\linked.png)\n\nIt is done.")], 3)
      .sized(["wrote", "saved", "linked"].map(t => new PictureSize(`D:\\repo\\${t}.png`, new ShownSize(120, 60))));
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".nol-teamrun-image-frame")).toHaveLength(5), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    const before = places();
    const drawnBefore = feed.all(".nol-teamrun-image").length;

    released.resolve(null);
    await drawnAsync(5);
    await feed.view.settleAsync();

    expect(drawnBefore).toBe(0);
    expect(places()).toEqual(before);
    expect(feed.all(".nol-teamrun-image-frame").map(t => [t.offsetWidth, t.offsetHeight])).toEqual(Array.from({ length: 5 }, () => [120, 60]));
  });

  it.each([
    ["JPEG with a density", "image/jpeg", (t: HTMLCanvasElement) => DensePicture.exifJpeg(t, 144, 6), 60, 120],
    ["JPEG with a density and a later XMP block", "image/jpeg", (t: HTMLCanvasElement) => DensePicture.withXmp(DensePicture.exifJpeg(t, 144, 6)), 60, 120],
    ["JPEG without a density it can use", "image/jpeg", (t: HTMLCanvasElement) => DensePicture.exifJpeg(t, 300, 6), 120, 240],
    ["PNG without a density", "image/png", (t: HTMLCanvasElement) => DensePicture.turnedPng(t, 6), 120, 240],
    ["WebP with a density, which a browser never turns", "image/webp", (t: HTMLCanvasElement) => DensePicture.webp(t, 144, 6), 120, 60]
  ])("gives a turned %s the same place before and after it is drawn, shared and inline", async (_name, mediaType, draw, width, height) => {
    const data = draw(DensePicture.canvas(240, 120));
    const released = holdDecodes();
    feed.context.answer(MethodName.WrittenImageShare, () => feed.context.share(`data:${mediaType};base64,${data}`, ImageDimensions.ofData(data)));
    feed.view.element().style.height = "1600px";
    feed.own("Show it.", 0).reply(`Linked:\n\n![Linked](D:\\repo\\turned.png)\n\nInline:\n\n![Inline](data:${mediaType};base64,${data})\n\nThat is all.`, 1);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".nol-teamrun-image-frame")).toHaveLength(2), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    const before = places();
    const drawnBefore = feed.all(".nol-teamrun-image").length;

    released.resolve(null);
    await drawnAsync(2);
    await feed.view.settleAsync();

    expect(drawnBefore).toBe(0);
    expect(places()).toEqual(before);
    expect(feed.all(".nol-teamrun-image-frame").map(t => [t.offsetWidth, t.offsetHeight])).toEqual([[width, height], [width, height]]);
  });
});
