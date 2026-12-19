/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import { DetailKind, MessageAttachment, MessageDetail, MethodName } from "@noldova/teamrun.protocol";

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

  beforeEach(() => feed = new OtherChatsFeed());

  afterEach(() => {
    vi.restoreAllMocks();
    ImageViewerService.release(feed.context);
    feed.release();
  });

  it("gives an attached, a linked, a generated and an inline picture its place in a chat opened fresh, so no row moves once they are drawn", async () => {
    const data = DensePicture.png(DensePicture.canvas(240, 120), 144);
    const decode = ImageViewerService.decodeAsync.bind(ImageViewerService);
    const released = new DeferredResponse();
    onTestFinished(() => released.resolve(null));
    vi.spyOn(ImageViewerService, "decodeAsync").mockImplementation(async url => {
      await released.promise;
      return decode(url);
    });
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
    const places = (): string[] => [...feed.all(".nol-teamrun-image-frame"), ...feed.all(".nol-markdown-paragraph")].map(t => {
      const { top, width, height } = t.getBoundingClientRect();
      return `${t.getAttribute("aria-label") ?? t.textContent.trim()}: ${[top, width, height].map(u => Math.round(u * 10) / 10).join(" ")}`;
    });
    const before = places();
    const drawnBefore = feed.all(".nol-teamrun-image").length;

    released.resolve(null);
    await Wait.until(() => expect(feed.all(".nol-teamrun-image")).toHaveLength(4));
    await feed.view.settleAsync();

    expect(drawnBefore).toBe(0);
    expect(places()).toEqual(before);
  });
});
