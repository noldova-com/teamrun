/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { AppIcons } from "../../app-icons.ts";

export class IconAppFolders {
  public static readonly BRAND: string = "node_modules/@noldova/brand/icons";
  private readonly folders: string[] = [];

  public create(files: Readonly<Record<string, string>>): string {
    const app = mkdtempSync(path.join(tmpdir(), "app-icons-"));
    this.folders.push(app);
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
      writeFileSync(path.join(app, file), text);
    }
    return app;
  }

  public removeAll(): void {
    for (const folder of this.folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  }

  public static read(app: string, ...segments: readonly string[]): string {
    return readFileSync(path.join(app, ...AppIcons.FOLDER.split("/"), ...segments), "utf8");
  }

  public static without(files: Readonly<Record<string, string>>, isLeftOut: (file: string) => boolean): Record<string, string> {
    return Object.fromEntries(Object.entries(files).filter(([t]) => !isLeftOut(t)));
  }
}
