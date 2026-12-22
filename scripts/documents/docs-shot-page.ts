/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import "@noldova/context.core";

export class DocsShotPage {
  private static readonly OLD: string = "old";
  private static readonly NEW: string = "new";
  private static readonly PAGE: string = "index.html";
  private static readonly STYLE: string = "body{font:14px system-ui;margin:24px;background:#8882}section{margin:0 0 40px}"
    + "div{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}img{max-width:100%;border:1px solid #8886}";

  private readonly folder: string;

  public constructor(folder: string) {
    this.folder = folder;
  }

  public async writeAsync(names: readonly string[], before: ReadonlyMap<string, Buffer>, after: ReadonlyMap<string, Buffer>): Promise<string> {
    await rm(this.folder, { recursive: true, force: true });
    await mkdir(path.join(this.folder, DocsShotPage.OLD), { recursive: true });
    await mkdir(path.join(this.folder, DocsShotPage.NEW));
    const sections: string[] = [];
    for (const name of names)
      sections.push(`<section><h2>${name}</h2><div>${await this.pictureAsync(DocsShotPage.OLD, name, before)}`
        + `${await this.pictureAsync(DocsShotPage.NEW, name, after)}</div></section>`);
    const page = path.join(this.folder, DocsShotPage.PAGE);
    await writeFile(page, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Documentation pictures</title><style>${DocsShotPage.STYLE}</style>`
      + `<h1>${names.length} documentation pictures differ: old on the left, new on the right</h1>${sections.join(String.empty)}</html>\n`);
    return page;
  }

  private async pictureAsync(side: string, name: string, pictures: ReadonlyMap<string, Buffer>): Promise<string> {
    const picture = pictures.get(name);
    if (Object.isUndefined(picture))
      return `<p>No ${side} picture</p>`;
    await writeFile(path.join(this.folder, side, name), picture);
    return `<img alt="${name}, ${side}" src="${side}/${name}">`;
  }
}
