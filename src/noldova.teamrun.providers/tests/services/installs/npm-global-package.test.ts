/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { NpmGlobalPackage } from "@noldova/teamrun.providers";

import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

const PACKAGE = "@openai/codex";

@TestClass
export class NpmGlobalPackageTests {
  @TestMethod
  public findsAPackageOnlyWhereItsManifestIs(): void {
    using directory = new TemporaryDirectory();
    const prefix = realpathSync(directory.path);
    const folder = join(prefix, "lib", "node_modules", "@openai", "codex");
    mkdirSync(join(folder, "bin"), { recursive: true });
    writeFileSync(join(folder, "bin", "codex.js"), "program");

    const missing = NpmGlobalPackage.find(join(folder, "bin", "codex.js"), PACKAGE, "linux");
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: PACKAGE, version: "0.174.0" }));
    const found = NpmGlobalPackage.find(join(folder, "bin", "codex.js"), PACKAGE, "linux");

    Assert.isNull(missing);
    Assert.areEqual(`${PACKAGE} ${prefix} 0.174.0`, Object.isNull(found) ? null : `${found.name} ${found.prefix} ${found.readVersion()}`);
  }

  @TestMethod
  public readsNoVersionFromAManifestWithoutOneWithAnotherFormOrThatIsntJson(): void {
    using directory = new TemporaryDirectory();
    const manifest = join(directory.path, "node_modules", "@openai", "codex", "package.json");
    mkdirSync(join(directory.path, "node_modules", "@openai", "codex"), { recursive: true });
    const program = join(directory.path, "codex.cmd");
    writeFileSync(program, "program");
    const versions: string[] = [];

    for (const text of [JSON.stringify({ name: PACKAGE }), JSON.stringify({ name: PACKAGE, version: "latest" }), "{", JSON.stringify({ version: "0.174.0" })]) {
      writeFileSync(manifest, text);
      const found = NpmGlobalPackage.find(program, PACKAGE, "win32");
      versions.push(String(Object.isNull(found) ? "not found" : found.readVersion()));
    }

    Assert.areEqual("null,null,null,0.174.0", versions.join(","));
  }
}
