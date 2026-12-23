/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../src/resources";
import { FolderMenuEntryKind } from "./folder-menu-entry-kind.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";

export class FolderMenuEntry {
  private static readonly ENTRIES: string = "button[nol-menu-item], button.nol-menu-item-action";
  private static readonly FOLDER: string = ".nol-teamrun-folder";
  private static readonly OTHER_FOLDERS: string = ".nol-teamrun-extra-folder, .nol-teamrun-scratch-folder";

  public readonly kind: FolderMenuEntryKind;
  public readonly text: string;

  public constructor(kind: FolderMenuEntryKind, text: string) {
    this.kind = kind;
    this.text = text;
  }

  public static main(name: string, path: string): FolderMenuEntry {
    return FolderMenuEntry.folder(`${name}, ${Resources.mainFolderNote}`, path);
  }

  public static folder(name: string, path: string): FolderMenuEntry {
    return new FolderMenuEntry(FolderMenuEntryKind.Folder, `${name} | ${path}`);
  }

  public static action(label: string): FolderMenuEntry {
    return new FolderMenuEntry(FolderMenuEntryKind.Action, label);
  }

  public static item(label: string): FolderMenuEntry {
    return new FolderMenuEntry(FolderMenuEntryKind.Item, label);
  }

  public static listIn(menu: Element): FolderMenuEntry[] {
    return [...menu.querySelectorAll(FolderMenuEntry.ENTRIES)].map(t => FolderMenuEntry.of(t));
  }

  public static mainIn(menu: Element): FolderMenuEntry[] {
    return [...menu.querySelectorAll(FolderMenuEntry.ENTRIES)].filter(t => Object.isNull(t.closest(FolderMenuEntry.OTHER_FOLDERS))).map(t => FolderMenuEntry.of(t))
      .filter(t => t.text !== Resources.addFolderLabel);
  }

  private static of(element: Element): FolderMenuEntry {
    if (element.matches(".nol-menu-item-action"))
      return FolderMenuEntry.action(Required.of(element.getAttribute("aria-label")));
    const label = Required.of(PartReads.text(element, ".nol-menu-item-label"));
    if (Object.isNull(element.closest(FolderMenuEntry.FOLDER)))
      return FolderMenuEntry.item(label);
    const note = PartReads.text(element, ".nol-menu-item-note");

    return FolderMenuEntry.folder(Object.isUndefined(note) ? label : `${label}, ${note}`, Required.of(PartReads.text(element, ".nol-menu-item-description")));
  }
}
