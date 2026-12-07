/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { FolderMenuEntryKind } from "./folder-menu-entry-kind.fixture";
import { Required } from "./required.fixture";

export class FolderMenuEntry {
  public static readonly separator: FolderMenuEntry = new FolderMenuEntry(FolderMenuEntryKind.Separator, String.empty);
  private static readonly ENTRIES: string = ".nol-menu-label, .nol-teamrun-folder, .nol-teamrun-folder-remove, button[nol-menu-item], nol-menu-separator";

  public readonly kind: FolderMenuEntryKind;
  public readonly text: string;

  public constructor(kind: FolderMenuEntryKind, text: string) {
    this.kind = kind;
    this.text = text;
  }

  public static caption(text: string): FolderMenuEntry {
    return new FolderMenuEntry(FolderMenuEntryKind.Caption, text);
  }

  public static folder(name: string, path: string): FolderMenuEntry {
    return new FolderMenuEntry(FolderMenuEntryKind.Folder, `${name} | ${path}`);
  }

  public static remove(label: string): FolderMenuEntry {
    return new FolderMenuEntry(FolderMenuEntryKind.Remove, label);
  }

  public static item(label: string): FolderMenuEntry {
    return new FolderMenuEntry(FolderMenuEntryKind.Item, label);
  }

  public static listIn(menu: Element): FolderMenuEntry[] {
    return [...menu.querySelectorAll(FolderMenuEntry.ENTRIES)].map(t => FolderMenuEntry.of(t));
  }

  private static of(element: Element): FolderMenuEntry {
    if (element.matches(".nol-menu-label"))
      return FolderMenuEntry.caption(FolderMenuEntry.textOf(element));
    if (element.matches(".nol-teamrun-folder"))
      return FolderMenuEntry.folder(FolderMenuEntry.textOf(element.querySelector(".nol-teamrun-folder-name")),
        FolderMenuEntry.textOf(element.querySelector(".nol-teamrun-folder-path")));
    if (element.matches(".nol-teamrun-folder-remove"))
      return FolderMenuEntry.remove(Required.of(element.getAttribute("aria-label")));
    if (element.matches("nol-menu-separator"))
      return FolderMenuEntry.separator;

    return FolderMenuEntry.item(FolderMenuEntry.textOf(element.querySelector(".nol-menu-item-label")));
  }

  private static textOf(element: Element | null): string {
    return Required.of(Required.of(element).textContent).trim();
  }
}
