/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export class StartedTests {
  public static readonly FILE: string = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..", "_build", "e2e", "started-test.txt");

  public static begin(name: string, file: string = StartedTests.FILE): void {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, name);
  }

  public static end(file: string = StartedTests.FILE): void {
    rmSync(file, { force: true });
  }

  public static takeUnfinished(file: string = StartedTests.FILE): string | null {
    if (!existsSync(file))
      return null;
    const name = readFileSync(file, "utf8");
    rmSync(file, { force: true });
    return name;
  }
}
