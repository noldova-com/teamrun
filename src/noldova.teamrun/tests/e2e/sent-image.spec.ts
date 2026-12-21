/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { crc32, deflateSync } from "node:zlib";

import { expect, type Locator } from "playwright/test";

import { DocsScene } from "./fixtures/docs-scene.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const WIDTH: number = 48;
const HEIGHT: number = 32;
const TEXT: string = "Here is a picture.";
const ASK: string = "Show me the picture.";
const DENSE_WIDTH: number = 320;
const DENSE_HEIGHT: number = 200;
const PIXELS_PER_METER: number = 5669;
const SCALES: readonly number[] = [1, 1.5, 2];

class TestPng {
  private static readonly SIGNATURE: Buffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  public static of(width: number, height: number, perMeter: number | null = null): Buffer {
    const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from([0x33, 0x77, 0xaa]))]);
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([TestPng.SIGNATURE, TestPng.chunkOf("IHDR", header), ...perMeter === null ? [] : [TestPng.chunkOf("pHYs", TestPng.physicalOf(perMeter))],
      TestPng.chunkOf("IDAT", deflateSync(Buffer.concat(Array.from({ length: height }, () => row)))), TestPng.chunkOf("IEND", Buffer.alloc(0))]);
  }

  private static physicalOf(perMeter: number): Buffer {
    const data = Buffer.alloc(9);
    data.writeUInt32BE(perMeter, 0);
    data.writeUInt32BE(perMeter, 4);
    data.writeUInt8(1, 8);
    return data;
  }

  private static chunkOf(type: string, data: Buffer): Buffer {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, "latin1");
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
    return Buffer.concat([head, data, tail]);
  }
}

interface IFoundBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface IFoundBoxes {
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

  public expectInside(outer: Box): void {
    expect(this.x).toBeGreaterThanOrEqual(outer.x);
    expect(this.y).toBeGreaterThanOrEqual(outer.y);
    expect(this.x + this.width).toBeLessThanOrEqual(outer.x + outer.width);
    expect(this.y + this.height).toBeLessThanOrEqual(outer.y + outer.height);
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

  private constructor(found: IFoundBoxes) {
    this.message = new Box(found.message);
    this.figure = new Box(found.figure);
    this.frame = new Box(found.frame);
    this.image = new Box(found.image);
  }

  public static async ofAsync(message: Locator, selectors: ImageSelectors): Promise<ImageBoxes> {
    return new ImageBoxes(await message.evaluate((element: Element, wanted: ImageSelectors): IFoundBoxes => {
      const boxOf = (target: Element): IFoundBox => {
        const box = target.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height };
      };
      const onlyOf = (scope: Element, selector: string): Element => {
        const found = scope.querySelectorAll(selector);
        const first = found.item(0);
        if (found.length !== 1 || !(first instanceof Element))
          throw new Error(`${selector} matches ${found.length} elements in the message, not one.`);
        return first;
      };
      const figure = onlyOf(element, wanted.figure);
      return { message: boxOf(element), figure: boxOf(figure), frame: boxOf(onlyOf(figure, wanted.frame)), image: boxOf(onlyOf(figure, wanted.image)) };
    }, selectors));
  }
}

test.describe("a sent message's image", () => {
  test("shows in the history inside its message, at its own size and shape, from its desktop-file share", async ({ app }) => {
    const page = await app.openChatAsync();
    await page.locator("input[type=file]").setInputFiles({ name: "picture.png", mimeType: "image/png", buffer: TestPng.of(WIDTH, HEIGHT) });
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
    const boxes = await ImageBoxes.ofAsync(message, new ImageSelectors(".nol-teamrun-image-preview", ".nol-teamrun-image-frame", "img.nol-teamrun-image[alt='picture.png']"));
    expect(boxes.figure.width).toBeCloseTo(WIDTH, 0);
    expect(boxes.frame.width / boxes.frame.height).toBeCloseTo(WIDTH / HEIGHT, 1);
    expect(boxes.image.width / boxes.image.height).toBeCloseTo(WIDTH / HEIGHT, 1);
    boxes.figure.expectInside(boxes.message);
    boxes.image.expectInside(boxes.frame);
    expect(app.unexpectedFailures).toEqual([]);
  });

  for (const scale of SCALES)
    test(`shows a picture of twice the density at half its pixels, attached or in a reply, on a screen at ${scale * 100}%`, async ({ app }) => {
      const png = TestPng.of(DENSE_WIDTH, DENSE_HEIGHT, PIXELS_PER_METER);
      const scene = new DocsScene().reply(ASK, `Here it is:\n\n![Shot](data:image/png;base64,${png.toString("base64")})`);
      const page = await app.openChatAsync(scene.variablesIn(app.work), [], [`--force-device-scale-factor=${scale}`]);
      const images = page.locator(".nol-teamrun-image-preview img.nol-teamrun-image");
      await app.sendAsync(ASK);
      await expect(images).toHaveCount(1, { timeout: 60_000 });
      await page.locator("input[type=file]").setInputFiles({ name: "picture.png", mimeType: "image/png", buffer: png });
      await expect(page.locator(".nol-teamrun-composer-preview")).toHaveCount(1, { timeout: 30_000 });

      await app.sendAsync(TEXT);

      await expect(images).toHaveCount(2, { timeout: 60_000 });
      await expect(images.last()).toHaveAttribute("src", /^desktop-file:\/\//);
      const sizesAsync = (): Promise<number[][]> => page.locator(".nol-teamrun-image-preview").evaluateAll(t => t.map(u => {
        const { width, height } = (u.querySelector(".nol-teamrun-image-frame") ?? u).getBoundingClientRect();
        return [Math.round(width), Math.round(height)];
      }));
      await expect.poll(sizesAsync, TeamRunApp.pollOf(30_000)).toEqual([[DENSE_WIDTH / 2, DENSE_HEIGHT / 2], [DENSE_WIDTH / 2, DENSE_HEIGHT / 2]]);
      expect(await page.evaluate(() => devicePixelRatio)).toBe(scale);
      expect(app.unexpectedFailures).toEqual([]);
    });
});
