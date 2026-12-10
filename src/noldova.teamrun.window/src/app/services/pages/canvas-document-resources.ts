/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IconName } from "@noldova/ui.components.angular";

export class CanvasDocumentResources {
  public static readonly documentName: string = "teamrun.canvas";
  public static readonly profileKey: string = "pages";
  public static readonly tabGlyph: IconName = "dashboard";
  public static readonly stoppedGlyph: IconName = "sentiment_dissatisfied";
  public static readonly stoppedHeading: string = "This canvas stopped responding";
  public static readonly stoppedDetail: string = "TeamRun stopped it; the rest of TeamRun and its pages are fine. Reload to run it again.";
  public static readonly openFailedHeading: string = "This canvas couldn't be opened";
  public static readonly openFailedDetail: string = "It may have been removed with its chat. Reload to try again.";
  public static readonly focusFailedHeading: string = "This artboard couldn't be focused";
  public static readonly focusFailedDetail: string = "TeamRun couldn't move the view to it. Reload to show the whole canvas again.";
  public static readonly reload: string = "Reload";
  public static readonly toolbarLabel: string = "Canvas";
  public static readonly zoomIn: string = "Zoom in";
  public static readonly zoomOut: string = "Zoom out";
  public static readonly zoomMenu: string = "Zoom and focus";
  public static readonly fit: string = "Fit the canvas";
  public static readonly artboardsHeading: string = "Focus an artboard";
  public static readonly focusNext: string = "Focus the next artboard";
  public static readonly zoomInGlyph: IconName = "zoom_in";
  public static readonly zoomOutGlyph: IconName = "zoom_out";
  public static readonly fitGlyph: IconName = "fit_screen";
  public static readonly focusGlyph: IconName = "center_focus_strong";
  public static readonly fitKey: string = "fitCanvas";
  public static readonly focusNextKey: string = "focusNextArtboard";
  public static readonly fitChord: string = "Mod+Shift+1";
  public static readonly focusNextChord: string = "Mod+Shift+2";
  public static readonly zoomSteps: readonly number[] = [0.25, 0.5, 1, 2];
  public static readonly minimumZoom: number = 0.25;
  public static readonly maximumZoom: number = 4;
  public static readonly focusMargin: number = 48;

  public static formatZoomMenu(zoom: string): string {
    return `${CanvasDocumentResources.zoomMenu}, ${zoom}`;
  }

  public static formatZoom(factor: number): string {
    return `${String(Math.round(factor * 100))}%`;
  }

  public static zoomOf(fit: number): number {
    return Math.min(CanvasDocumentResources.maximumZoom, Math.max(CanvasDocumentResources.minimumZoom, fit));
  }

  public static formatFocusAddress(address: string, anchor: string): string {
    return `${address}#${encodeURIComponent(anchor)}`;
  }
}
