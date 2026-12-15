/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ToolCall, ToolCallViews } from "@noldova/ui.components.angular";

export class ActivityRow {
  public readonly key: string;
  public readonly call: ToolCall | null;
  public readonly text: string;
  public readonly isUnreadable: boolean;
  public readonly views: ToolCallViews;
  public readonly titles: ReadonlyMap<string, string>;

  public constructor(key: string, call: ToolCall | null, text: string, isUnreadable: boolean = false, views: ToolCallViews = ToolCallViews.empty,
    titles: ReadonlyMap<string, string> = new Map()) {
    this.key = key;
    this.call = call;
    this.text = text;
    this.isUnreadable = isUnreadable;
    this.views = views;
    this.titles = titles;
  }
}
