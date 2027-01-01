/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFile } from "node:fs/promises";

export class MadeArchive {
  public static async writeAsync(file: string, files: object): Promise<void> {
    const header = Buffer.from(JSON.stringify({ files }));
    const sizes = Buffer.alloc(16);
    sizes.writeUInt32LE(4, 0);
    sizes.writeUInt32LE(header.length + 8, 4);
    sizes.writeUInt32LE(header.length + 4, 8);
    sizes.writeUInt32LE(header.length, 12);
    await writeFile(file, Buffer.concat([sizes, header]));
  }
}
