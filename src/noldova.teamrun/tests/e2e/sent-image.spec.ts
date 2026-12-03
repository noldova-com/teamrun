/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { crc32, deflateSync } from "node:zlib";

import { expect, type Locator } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const WIDTH: number = 48;
const HEIGHT: number = 32;
const TEXT: string = "Here is a picture.";

function chunkOf(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, tail]);
}

function pngOf(width: number, height: number): Buffer {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([0x33, 0x77, 0xaa]))]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunkOf("IHDR", header),
    chunkOf("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))), chunkOf("IEND", Buffer.alloc(0))]);
}

interface IFoundBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface IFoundBoxes {
  readonly figures: number;
  readonly frames: number;
  readonly images: number;
  readonly message: IFoundBox;
  readonly figure: IFoundBox;
  readonly frame: IFoundBox;
  readonly image: IFoundBox;
}

class Box {
  public readonly x: number;
  public readonly y: number;
  public readonly width: number;
  public readonly height: number;

  public constructor(found: IFoundBox) {
    this.x = found.x;
    this.y = found.y;
    this.width = found.width;
    this.height = found.height;
  }
}

class ImageSelectors {
  public readonly figure: string;
  public readonly frame: string;
  public readonly image: string;

  public constructor(figure: string, frame: string, image: string) {
    this.figure = figure;
    this.frame = frame;
    this.image = image;
  }
}

class ImageBoxes {
  public readonly message: Box;
  public readonly figure: Box;
  public readonly frame: Box;
  public readonly image: Box;

  public constructor(found: IFoundBoxes) {
    this.message = new Box(found.message);
    this.figure = new Box(found.figure);
    this.frame = new Box(found.frame);
    this.image = new Box(found.image);
  }
}

async function boxesOf(message: Locator, selectors: ImageSelectors): Promise<ImageBoxes> {
  const found = await message.evaluate((element: Element, wanted: ImageSelectors): IFoundBoxes => {
    const boxOf = (target: Element | undefined): IFoundBox => {
      const box = target?.getBoundingClientRect();
      return { x: box?.x ?? 0, y: box?.y ?? 0, width: box?.width ?? 0, height: box?.height ?? 0 };
    };
    const figures = Array.from(element.querySelectorAll(wanted.figure));
    const [figure] = figures;
    const frames = Array.from(figure?.querySelectorAll(wanted.frame) ?? []);
    const images = Array.from(figure?.querySelectorAll(wanted.image) ?? []);
    const [frame] = frames;
    const [image] = images;
    return { figures: figures.length, frames: frames.length, images: images.length,
      message: boxOf(element), figure: boxOf(figure), frame: boxOf(frame), image: boxOf(image) };
  }, selectors);
  expect([found.figures, found.frames, found.images], "one figure, frame and image in the message").toEqual([1, 1, 1]);
  return new ImageBoxes(found);
}

function expectInside(inner: Box, outer: Box): void {
  expect(inner.x).toBeGreaterThanOrEqual(outer.x);
  expect(inner.y).toBeGreaterThanOrEqual(outer.y);
  expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
  expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
}

test.describe("a sent message's image", () => {
  test("shows in the history inside its message, at its own size and shape, from its desktop-file share", async ({ app }) => {
    const page = await app.openChatAsync();
    await page.locator("input[type=file]").setInputFiles({ name: "picture.png", mimeType: "image/png", buffer: pngOf(WIDTH, HEIGHT) });
    await expect(page.locator(".nol-teamrun-composer-preview")).toHaveCount(1, { timeout: 30_000 });
    await page.getByRole("combobox", { name: "Message", exact: true }).fill(TEXT);
    await expect(page.getByRole("button", { name: "Send", exact: true })).toBeEnabled({ timeout: 60_000 });
    await expect(page.getByText("No one in this chat takes images.")).toHaveCount(0);

    await app.sendAsync(TEXT);

    const message = page.locator("nol-teamrun-history-message", { hasText: TEXT });
    const figure = message.locator(".nol-teamrun-image-preview");
    const image = figure.locator("img.nol-teamrun-image[alt='picture.png']");
    await expect(image).toHaveAttribute("src", /^desktop-file:\/\//, { timeout: 60_000 });
    await expect.poll(() => image.evaluate((t: HTMLImageElement) => t.complete ? [t.naturalWidth, t.naturalHeight] : []), TeamRunApp.pollOf(30_000))
      .toEqual([WIDTH, HEIGHT]);
    const boxes = await boxesOf(message, new ImageSelectors(".nol-teamrun-image-preview", ".nol-teamrun-image-frame", "img.nol-teamrun-image[alt='picture.png']"));
    expect(boxes.figure.width).toBeCloseTo(WIDTH, 0);
    expect(boxes.frame.width / boxes.frame.height).toBeCloseTo(WIDTH / HEIGHT, 1);
    expect(boxes.image.width / boxes.image.height).toBeCloseTo(WIDTH / HEIGHT, 1);
    expectInside(boxes.figure, boxes.message);
    expectInside(boxes.image, boxes.frame);
    expect(app.unexpectedFailures).toEqual([]);
  });
});
