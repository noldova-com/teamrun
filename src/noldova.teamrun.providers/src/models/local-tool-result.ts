/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { LocalContentPart } from "./local-content-part.js";

export class LocalToolResult {
  public readonly output: string;
  public readonly isError: boolean;
  public readonly images: readonly LocalContentPart[];

  public constructor(output: string, isError: boolean, images: readonly LocalContentPart[] = []) {
    this.output = output;
    this.isError = isError;
    this.images = [...images];
  }

  public static ok(output: string): LocalToolResult {
    return new LocalToolResult(output, false);
  }

  public static failed(output: string): LocalToolResult {
    return new LocalToolResult(output, true);
  }
}
