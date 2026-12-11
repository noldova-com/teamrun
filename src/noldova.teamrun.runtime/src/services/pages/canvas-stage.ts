/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CanvasFrame, type CanvasArtboard } from "@noldova/teamrun.protocol";

import type { CanvasContent } from "../../models/pages/canvas-content.js";
import { PagesResources } from "./pages-resources.js";

export class CanvasStage {
  public readonly title: string;
  public readonly width: number;
  public readonly height: number;
  public readonly frames: readonly CanvasFrame[];
  private readonly artboards: readonly CanvasArtboard[];
  private readonly left: number;
  private readonly top: number;

  private constructor(title: string, width: number, height: number, frames: readonly CanvasFrame[], artboards: readonly CanvasArtboard[], left: number,
    top: number) {
    this.title = title;
    this.width = width;
    this.height = height;
    this.frames = frames;
    this.artboards = artboards;
    this.left = left;
    this.top = top;
  }

  public static of(content: CanvasContent): CanvasStage {
    const first = content.manifest.pages.slice(0, 1).map(t => t.id);
    const artboards = content.manifest.artboards.filter(t => !t.hidden && first.includes(t.canvasPage));
    const padding = PagesResources.stagePadding;
    if (artboards.length === 0)
      return new CanvasStage(content.canvas.title, 2 * padding, 2 * padding, [], [], 0, 0);
    const left = Math.min(...artboards.map(t => t.x)) - padding;
    const top = Math.min(...artboards.map(t => t.y)) - padding;
    const label = PagesResources.stageLabelHeight;
    const frames = artboards.map(t => new CanvasFrame(t.id, t.title, PagesResources.formatArtboardAnchor(t.id), t.x - left, t.y - top, t.width,
      t.height + label));
    const width = Math.max(...artboards.map(t => t.x + t.width)) - left + padding;
    const height = Math.max(...artboards.map(t => t.y + t.height)) - top + label + padding;
    return new CanvasStage(content.canvas.title, width, height, frames, artboards, left, top);
  }

  public htmlOf(addressOf: (pageId: string, version: number) => string, nonce: string): string {
    const title = CanvasStage.escape(this.title);
    if (this.artboards.length === 0)
      return PagesResources.formatEmptyStage(title);
    const placed = this.artboards.map(t => PagesResources.formatStageArtboard(CanvasStage.escape(PagesResources.formatArtboardAnchor(t.id)),
      CanvasStage.escape(t.title), t.x - this.left, t.y - this.top, t.width, t.height, CanvasStage.escape(addressOf(t.pageId, t.pageVersion))));
    return PagesResources.formatStage(title, this.width, this.height, placed.join(String.empty), nonce);
  }

  private static escape(text: string): string {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
  }
}
