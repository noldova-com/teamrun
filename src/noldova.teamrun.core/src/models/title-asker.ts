/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TurnRequest } from "./turn-request.js";
import type { TitleModel } from "./title-model.js";

export class TitleAsker {
  public readonly model: TitleModel;
  public readonly ask: (request: TurnRequest, signal: AbortSignal) => Promise<string | null>;

  public constructor(model: TitleModel, ask: (request: TurnRequest, signal: AbortSignal) => Promise<string | null>) {
    this.model = model;
    this.ask = ask;
  }
}
