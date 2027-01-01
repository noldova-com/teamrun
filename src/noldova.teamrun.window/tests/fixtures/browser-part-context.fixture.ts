/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import {
  StatusBarItem, type CommandContribution, type DocumentContribution, type SettingsPageContribution, type SettingsRow, type StatusBarItemContribution,
  type IWindowWebViews
} from "@noldova/desktop.window";
import { FakeWindowWebViews } from "@noldova/desktop.window/testing";

import { RecordingWindowPartContext } from "./recording-window-part-context.fixture";

export class BrowserPartContext extends RecordingWindowPartContext {
  public readonly settings: Map<string, JsonValue> = new Map<string, JsonValue>([
    ["browser.startTabs", "LastTabs"],
    ["browser.startPage", ""],
    ["browser.lastTab", "NoTab"],
    ["browser.pageZoom", "100"]
  ]);
  private readonly pageViews: FakeWindowWebViews = new FakeWindowWebViews();

  public constructor() {
    super();
    this.pageViews.allow("onDownload");
    this.pageViews.answer("downloadsAsync", () => Promise.resolve([]));
  }

  public override get webViews(): IWindowWebViews {
    return this.pageViews;
  }

  public override registerCommand(command: CommandContribution): void {
    this.commands.push(command);
  }

  public override registerDocument(document: DocumentContribution): void {
    this.documents.push(document);
  }

  public override registerStatusBarItem(item: StatusBarItemContribution): StatusBarItem {
    const registered = new StatusBarItem(item, () => undefined);
    this.statusBarItems.push(registered);
    return registered;
  }

  public override registerSettingsPage(page: SettingsPageContribution): void {
    this.settingsPages.push(page);
  }

  public override setSettingsRows(page: string, rows: readonly SettingsRow[]): void {
    this.settingsRows.set(page, [...rows]);
  }

  public override onDocumentClosed(_name: string, listener: (instance: string) => void): () => void {
    this.documentClosedListeners.add(listener);
    return () => {
      this.documentClosedListeners.delete(listener);
    };
  }

  public override onDocumentLeaving(): () => void {
    return () => undefined;
  }

  public override onTabGroupClosing(): () => void {
    return () => undefined;
  }

  public override readSetting(name: string): JsonValue | undefined {
    return this.settings.has(name) ? this.settings.get(name) : super.readSetting(name);
  }

  public override provideMenuGroup(): () => void {
    return () => undefined;
  }

  public override provideSettingCheck(): () => void {
    return () => undefined;
  }

  public override onSettingChanged(): () => void {
    return () => undefined;
  }
}
