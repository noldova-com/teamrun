/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IDocumentContributionOptions } from "@noldova/desktop.window";

export class WorkDotDocument implements IDocumentContributionOptions {
  public readonly showsWorkDot: boolean = true;
}
