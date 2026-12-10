/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { CanvasArtboard } from "@noldova/teamrun.protocol";

import type { CanvasContent } from "../../models/pages/canvas-content.js";
import { PagesResources } from "./pages-resources.js";

export class CanvasStage {
  public static htmlOf(content: CanvasContent, addressOf: (pageId: string, version: number) => string): string {
    const title = CanvasStage.escape(content.canvas.title);
    const first = content.manifest.pages.slice(0, 1).map(t => t.id);
    const artboards = content.manifest.artboards.filter(t => !t.hidden && first.includes(t.canvasPage));
    if (artboards.length === 0)
      return PagesResources.formatEmptyStage(title);
    const left = Math.min(...artboards.map(t => t.x));
    const top = Math.min(...artboards.map(t => t.y));
    const padding = PagesResources.stagePadding;
    const label = PagesResources.stageLabelHeight;
    const placed = artboards.map(t => CanvasStage.artboardOf(t, t.x - left + padding, t.y - top + padding, addressOf(t.pageId, t.pageVersion)));
    const width = Math.max(...artboards.map(t => t.x + t.width)) - left + 2 * padding;
    const height = Math.max(...artboards.map(t => t.y + t.height)) - top + label + 2 * padding;

    return PagesResources.formatStage(title, width, height, placed.join(String.empty));
  }

  private static artboardOf(artboard: CanvasArtboard, left: number, top: number, address: string): string {
    return PagesResources.formatStageArtboard(CanvasStage.escape(artboard.title), left, top, artboard.width, artboard.height, CanvasStage.escape(address));
  }

  private static escape(text: string): string {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\"", "&quot;").replaceAll("'", "&#39;");
  }
}
