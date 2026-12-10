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
  public static readonly reload: string = "Reload";
}
