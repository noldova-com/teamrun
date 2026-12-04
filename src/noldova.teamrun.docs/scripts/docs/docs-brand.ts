/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { copyFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";

import { BrandFileMissingException } from "./brand-file-missing.exception.ts";

export class DocsBrand {
  public static readonly FOLDER: string = "src/noldova.teamrun.docs/_build/brand";
  public static readonly FILES: readonly string[] = [
    "icons/teamrun-favicon.ico",
    "icons/teamrun.svg",
    "icons/teamrun-180.png",
    "icons/teamrun-glyph-on-light.svg",
    "icons/teamrun-glyph-on-dark.svg",
    "logos/teamrun-wordmark-on-light.svg"
  ];
  private static readonly PACKAGE: readonly string[] = ["node_modules", "@noldova", "brand"];

  private readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  public async copyAsync(): Promise<void> {
    const brand = path.join(this.root, ...DocsBrand.PACKAGE);
    for (const file of DocsBrand.FILES)
      if (!existsSync(path.join(brand, ...file.split("/"))))
        throw new BrandFileMissingException(file);
    const target = path.join(this.root, ...DocsBrand.FOLDER.split("/"));
    await rm(target, { recursive: true, force: true });
    await mkdir(target, { recursive: true });
    for (const file of DocsBrand.FILES)
      await copyFile(path.join(brand, ...file.split("/")), path.join(target, path.posix.basename(file)));
  }
}
