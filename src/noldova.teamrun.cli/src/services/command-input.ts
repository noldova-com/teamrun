/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { addAbortSignal, type Readable } from "node:stream";
import { text as readText } from "node:stream/consumers";

import { UsageException } from "@noldova/desktop.cli";

import { Resources } from "../resources.js";

export class CommandInput {
  public static async readAsync(input: Readable, signal: AbortSignal): Promise<string> {
    if ("isTTY" in input && input.isTTY === true)
      throw new UsageException(Resources.terminalInput);
    signal.throwIfAborted();
    const text = (await readText(addAbortSignal(signal, input))).replace(Resources.byteOrderMarkPattern, String.empty)
      .replaceAll(Resources.windowsLineSeparator, Resources.lineSeparator).replace(Resources.finalLineSeparatorPattern, String.empty);
    if (text.length === 0)
      throw new UsageException(Resources.emptyInput);

    return text;
  }
}
