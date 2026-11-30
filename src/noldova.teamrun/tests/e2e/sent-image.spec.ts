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
  readonly count: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

class Box {
  public readonly x: number;
  public readonly y: number;
  public readonly width: number;
  public readonly height: number;

  public constructor(x: number, y: number, width: number, height: number) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }
}

class ImageBoxes {
  public readonly message: Box;
  public readonly figure: Box;
  public readonly frame: Box;
  public readonly image: Box;

  public constructor(message: Box, figure: Box, frame: Box, image: Box) {
    this.message = message;
    this.figure = figure;
    this.frame = frame;
    this.image = image;
  }
}

async function boxOf(target: Locator): Promise<Box> {
  const found = await target.evaluateAll((elements: Element[]): IFoundBox => {
    const box = elements.length === 1 ? elements[0]?.getBoundingClientRect() : undefined;
    return { count: elements.length, x: box?.x ?? 0, y: box?.y ?? 0, width: box?.width ?? 0, height: box?.height ?? 0 };
  });
  expect(found.count, `${target} matches one element`).toBe(1);
  return new Box(found.x, found.y, found.width, found.height);
}

async function boxesOf(message: Locator, figure: string, frame: string, image: string): Promise<ImageBoxes> {
  const shown = message.locator(figure);
  return new ImageBoxes(await boxOf(message), await boxOf(shown), await boxOf(shown.locator(frame)), await boxOf(shown.locator(image)));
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
    const boxes = await boxesOf(message, ".nol-teamrun-image-preview", ".nol-teamrun-image-frame", "img.nol-teamrun-image[alt='picture.png']");
    expect(boxes.figure.width).toBeCloseTo(WIDTH, 0);
    expect(boxes.frame.width / boxes.frame.height).toBeCloseTo(WIDTH / HEIGHT, 1);
    expect(boxes.image.width / boxes.image.height).toBeCloseTo(WIDTH / HEIGHT, 1);
    expectInside(boxes.figure, boxes.message);
    expectInside(boxes.image, boxes.frame);
    expect(app.unexpectedFailures).toEqual([]);
  });
});
