/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException, ArgumentOutOfRangeException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { PageKind } from "../../enums/pages/page-kind.js";
import { CanvasChecks } from "./canvas-checks.js";
import { CanvasFrame } from "./canvas-frame.js";
import { CanvasResources } from "./canvas-resources.js";
import { Page } from "./page.js";
import { PageResources } from "./page-resources.js";
import { PageVersion } from "./page-version.js";

export class CanvasView {
  public readonly page: Page;
  public readonly versions: readonly PageVersion[];
  public readonly version: number;
  public readonly address: string;
  public readonly width: number;
  public readonly height: number;
  public readonly frames: readonly CanvasFrame[];

  public constructor(page: Page, versions: readonly PageVersion[], version: number, address: string, width: number, height: number,
    frames: readonly CanvasFrame[]) {
    if (page.kind !== PageKind.Canvas)
      throw new ArgumentException(PageResources.notACanvas, PageResources.pageField);
    if (!versions.some(t => t.version === version))
      throw new ArgumentOutOfRangeException(PageResources.versionField, version);
    ArgumentException.throwIfNullOrWhitespace(address, PageResources.addressField);
    CanvasChecks.requirePositive(CanvasResources.widthField, width);
    CanvasChecks.requirePositive(CanvasResources.heightField, height);

    this.page = page;
    this.versions = versions;
    this.version = version;
    this.address = address;
    this.width = width;
    this.height = height;
    this.frames = frames;
  }

  public static fromJson(value: unknown, path?: string): CanvasView {
    const reader = JsonReader.fromValue(value, path);
    const page = reader.readObject(PageResources.pageField);
    return new CanvasView(Page.fromJson(page.toJson(), page.path), reader.readObjectArray(PageResources.versionsField).map(t => PageVersion.fromJson(t.toJson(), t.path)),
      reader.readInteger(PageResources.versionField), reader.readNonBlankString(PageResources.addressField), reader.readNumber(CanvasResources.widthField),
      reader.readNumber(CanvasResources.heightField), reader.readObjectArray(CanvasResources.framesField).map(t => CanvasFrame.fromJson(t.toJson(), t.path)));
  }

  public toJson(): JsonObject {
    return {
      [PageResources.pageField]: this.page.toJson(),
      [PageResources.versionsField]: this.versions.map(t => t.toJson()),
      [PageResources.versionField]: this.version,
      [PageResources.addressField]: this.address,
      [CanvasResources.widthField]: this.width,
      [CanvasResources.heightField]: this.height,
      [CanvasResources.framesField]: this.frames.map(t => t.toJson())
    };
  }
}
