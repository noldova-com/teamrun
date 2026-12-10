/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { JsonReader } from "@noldova/context.json";
import { Assert } from "@noldova/context.testing";
import type { MessageDetail } from "@noldova/teamrun.protocol";

export class ImagePayload {
  public readonly imageData: string | null;
  public readonly storedPath: string | null;

  public constructor(imageData: string | null, storedPath: string | null) {
    this.imageData = imageData;
    this.storedPath = storedPath;
  }

  public static of(detail: MessageDetail | undefined): ImagePayload {
    Assert.isDefined(detail);
    const reader = JsonReader.fromValue(detail.payload);
    return new ImagePayload(reader.readNullableString("imageData"), reader.hasField("storedPath") ? reader.readNullableString("storedPath") : null);
  }
}
