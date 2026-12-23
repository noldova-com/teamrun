/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { LocalResources } from "../services/local/local-resources.js";
import type { LocalContentPart } from "./local-content-part.js";

export class LocalToolResult {
  public readonly output: string;
  public readonly isError: boolean;
  public readonly images: readonly LocalContentPart[];
  public readonly isDenied: boolean;

  public constructor(output: string, isError: boolean, images: readonly LocalContentPart[] = [], isDenied: boolean = false) {
    this.output = output;
    this.isError = isError;
    this.images = [...images];
    this.isDenied = isDenied;
  }

  public textWithin(length: number, notes: readonly string[]): string {
    const left = notes.reduce((total, note) => total - note.length - 2, length);
    return [LocalResources.shorten(this.output, Math.max(0, left)), ...notes].join("\n\n");
  }

  public static ok(output: string): LocalToolResult {
    return new LocalToolResult(output, false);
  }

  public static failed(output: string): LocalToolResult {
    return new LocalToolResult(output, true);
  }

  public static denied(output: string): LocalToolResult {
    return new LocalToolResult(output, true, [], true);
  }
}
