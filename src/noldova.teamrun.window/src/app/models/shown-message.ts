/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { LoadedDetail } from "./loaded-detail";

export class ShownMessage {
  public readonly loaded: ReadonlyMap<string, LoadedDetail>;
  public readonly message: Message;

  public constructor(loaded: ReadonlyMap<string, LoadedDetail>, message: Message) {
    this.loaded = loaded;
    this.message = message;
  }
}
