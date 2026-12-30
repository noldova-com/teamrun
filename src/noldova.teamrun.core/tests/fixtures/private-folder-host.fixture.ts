/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpathSync } from "node:fs";
import { join } from "node:path";

import { PrivateFolderReader, PrivateFolders, PrivateFolderWriter } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";

import type { CoreHost } from "./core-host.fixture.js";
import type { TemporaryDataDirectory } from "./temporary-data-directory.fixture.js";

export class PrivateFolderHost {
  public readonly shop: string;
  public readonly garden: string;
  public readonly reader: PrivateFolderReader;
  public readonly timer: ManualTimer = new ManualTimer();
  public readonly writer: PrivateFolderWriter;

  public constructor(data: TemporaryDataDirectory) {
    const home = realpathSync(data.home);
    this.shop = join(home, "shop");
    this.garden = join(home, "garden");
    this.reader = new PrivateFolderReader(data.path);
    this.writer = new PrivateFolderWriter(this.reader, this.timer);
  }

  public get file(): string {
    return this.reader.file;
  }

  public foldersOf(host: CoreHost): PrivateFolders {
    return new PrivateFolders(host.context, host.timer);
  }
}
