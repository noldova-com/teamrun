/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { EventChannel, IMethodHandler, IRuntimeWebViews } from "@noldova/desktop.runtime";

export interface IPagesServingContext {
  readonly moduleId: string;
  readonly webViews: IRuntimeWebViews;

  registerMethod(name: string, handler: IMethodHandler): void;
  declareEvent(name: string): EventChannel;
}
