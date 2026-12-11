/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ExecutableSource, LocatedExecutable } from "@noldova/teamrun.providers";

export class FakeTar {
  private static readonly SCRIPT: string = `const fs = require("node:fs");
const path = require("node:path");
const args = process.argv;
const unzip = archive => {
  const entries = {};
  let offset = 0;
  while (archive.readUInt32LE(offset) === 0x04034b50) {
    const size = archive.readUInt32LE(offset + 18);
    const nameLength = archive.readUInt16LE(offset + 26);
    const start = offset + 30 + nameLength + archive.readUInt16LE(offset + 28);
    entries[archive.toString("utf8", offset + 30, offset + 30 + nameLength)] = archive.subarray(start, start + size);
    offset = start + size;
  }
  return entries;
};
let files = null;
try {
  const archive = fs.readFileSync(args[args.indexOf("-xf") + 1]);
  files = archive.length >= 4 && archive.readUInt32LE(0) === 0x04034b50 ? unzip(archive) : JSON.parse(archive.toString("utf8"));
}
catch {
  process.exit(9);
}
const directory = args[args.indexOf("-C") + 1];
for (const [name, text] of Object.entries(files)) {
  fs.mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
  if (String(text).startsWith("->"))
    fs.symlinkSync(String(text).slice(2), path.join(directory, name), process.platform === "win32" ? "junction" : "file");
  else
    fs.writeFileSync(path.join(directory, name), text);
}
`;

  public static create(directory: string): LocatedExecutable {
    const script = join(directory, "fake-tar.cjs");
    writeFileSync(script, FakeTar.SCRIPT);
    return new LocatedExecutable(process.execPath, ExecutableSource.Path, [script]);
  }

  public static archive(files: Readonly<Record<string, string>>): Buffer {
    return Buffer.from(JSON.stringify(files));
  }
}
