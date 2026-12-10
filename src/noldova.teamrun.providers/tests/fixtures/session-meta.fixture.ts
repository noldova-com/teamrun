/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

export class SessionMeta {
  public static effortOf(meta: string): string {
    const reader = meta === "null" ? null : JsonReader.parse(meta);
    return String(Object.isNull(reader) || !reader.hasField("reasoningEffort") ? null : reader.readNullableString("reasoningEffort"));
  }
}
