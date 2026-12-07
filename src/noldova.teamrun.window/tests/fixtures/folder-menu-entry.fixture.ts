/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class FolderMenuEntry {
  public static readonly separator: FolderMenuEntry = new FolderMenuEntry("separator", String.empty);
  private static readonly ENTRIES: string = ".nol-menu-label, .nol-teamrun-folder, button[nol-menu-item], nol-menu-separator";

  public readonly kind: string;
  public readonly text: string;

  public constructor(kind: string, text: string) {
    this.kind = kind;
    this.text = text;
  }

  public static caption(text: string): FolderMenuEntry {
    return new FolderMenuEntry("caption", text);
  }

  public static folder(name: string, path: string): FolderMenuEntry {
    return new FolderMenuEntry("folder", `${name} | ${path}`);
  }

  public static item(label: string): FolderMenuEntry {
    return new FolderMenuEntry("item", label);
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
    if (element.matches("nol-menu-separator"))
      return FolderMenuEntry.separator;

    return FolderMenuEntry.item(FolderMenuEntry.textOf(element.querySelector(".nol-menu-item-label")));
  }

  private static textOf(element: Element | null): string {
    return element?.textContent?.trim() ?? String.empty;
  }
}
