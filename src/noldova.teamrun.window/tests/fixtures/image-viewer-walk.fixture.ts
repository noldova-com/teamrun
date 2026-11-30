/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { PartReads } from "./part-reads.fixture";
import { Wait } from "./wait.fixture";

export class ImageViewerWalk {
  private static readonly VIEWER: string = "nol-teamrun-image-viewer";
  private static readonly NAME: string = ".nol-teamrun-image-viewer-name";
  private static readonly PREVIOUS: string = ".nol-teamrun-image-previous";
  private static readonly NEXT: string = ".nol-teamrun-image-next";

  public static get shownName(): string | undefined {
    return PartReads.text(document, `${ImageViewerWalk.VIEWER} ${ImageViewerWalk.NAME}`);
  }

  public static async namesAsync(): Promise<readonly string[]> {
    const viewer = PartReads.one(document, ImageViewerWalk.VIEWER);
    while (!PartReads.buttonOf(viewer.querySelector(ImageViewerWalk.PREVIOUS)).disabled)
      await ImageViewerWalk.stepAsync(viewer, ImageViewerWalk.PREVIOUS);
    const names = [PartReads.text(viewer, ImageViewerWalk.NAME) ?? ""];
    while (!PartReads.buttonOf(viewer.querySelector(ImageViewerWalk.NEXT)).disabled) {
      await ImageViewerWalk.stepAsync(viewer, ImageViewerWalk.NEXT);
      names.push(PartReads.text(viewer, ImageViewerWalk.NAME) ?? "");
    }
    return names;
  }

  public static async closeAsync(): Promise<void> {
    PartReads.one(document, `${ImageViewerWalk.VIEWER} .nol-teamrun-image-close`).click();
    await Wait.until(() => expect(document.querySelector(ImageViewerWalk.VIEWER)).toBeNull());
  }

  private static async stepAsync(viewer: HTMLElement, selector: string): Promise<void> {
    const before = PartReads.text(viewer, ImageViewerWalk.NAME);
    PartReads.buttonOf(viewer.querySelector(selector)).click();
    await Wait.until(() => expect(PartReads.text(viewer, ImageViewerWalk.NAME)).not.toBe(before));
  }
}
