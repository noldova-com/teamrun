/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { CanvasChecks } from "./canvas-checks.js";
import { CanvasResources } from "./canvas-resources.js";

export class CanvasFrame {
  public readonly artboardId: string;
  public readonly title: string;
  public readonly anchor: string;
  public readonly x: number;
  public readonly y: number;
  public readonly width: number;
  public readonly height: number;

  public constructor(artboardId: string, title: string, anchor: string, x: number, y: number, width: number, height: number) {
    ArgumentException.throwIfNullOrWhitespace(artboardId, CanvasResources.artboardIdField);
    ArgumentException.throwIfNullOrWhitespace(title, CanvasResources.titleField);
    ArgumentException.throwIfNullOrWhitespace(anchor, CanvasResources.anchorField);
    CanvasChecks.requireFinite(CanvasResources.xField, x);
    CanvasChecks.requireFinite(CanvasResources.yField, y);
    CanvasChecks.requirePositive(CanvasResources.widthField, width);
    CanvasChecks.requirePositive(CanvasResources.heightField, height);

    this.artboardId = artboardId;
    this.title = title;
    this.anchor = anchor;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  public static fromJson(value: unknown, path?: string): CanvasFrame {
    const reader = JsonReader.fromValue(value, path);
    return new CanvasFrame(
      reader.readNonBlankString(CanvasResources.artboardIdField),
      reader.readNonBlankString(CanvasResources.titleField),
      reader.readNonBlankString(CanvasResources.anchorField),
      reader.readNumber(CanvasResources.xField),
      reader.readNumber(CanvasResources.yField),
      reader.readNumber(CanvasResources.widthField),
      reader.readNumber(CanvasResources.heightField));
  }

  public toJson(): JsonObject {
    return {
      [CanvasResources.artboardIdField]: this.artboardId,
      [CanvasResources.titleField]: this.title,
      [CanvasResources.anchorField]: this.anchor,
      [CanvasResources.xField]: this.x,
      [CanvasResources.yField]: this.y,
      [CanvasResources.widthField]: this.width,
      [CanvasResources.heightField]: this.height
    };
  }
}
