/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { realpathSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CheckCommandReader, CheckCommands, Resources } from "@noldova/teamrun.core";

import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class CheckCommandReaderTests {
  @TestMethod
  @TestData("Shop.sln", "dotnet build, dotnet test")
  @TestData("Shop.slnx", "dotnet build, dotnet test")
  @TestData("Shop.csproj", "dotnet build, dotnet test")
  @TestData("Cargo.toml", "cargo build, cargo test")
  @TestData("go.mod", "go build ./..., go test ./...")
  @TestData("notes.md", "")
  public async findsTheCommandsOfTheFoldersTool(file: string, expected: string): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, file), "");

    const commands = await CheckCommandReader.readAsync(folder.path);

    Assert.areEqual(expected, commands.all.join(", "));
    Assert.areEqual(expected === "", commands.key === "");
  }

  @TestMethod
  @TestData("package-lock.json", "npm run build, npm test")
  @TestData("pnpm-lock.yaml", "pnpm run build, pnpm test")
  @TestData("yarn.lock", "yarn run build, yarn test")
  public async runsAPackagesScriptsWithItsOwnTool(lock: string, expected: string): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, lock), "");
    writeFileSync(join(folder.path, "package.json"), JSON.stringify({ scripts: { build: "tsc", test: "node test.js" } }));

    Assert.areEqual(expected, (await CheckCommandReader.readAsync(folder.path)).all.join(", "));
  }

  @TestMethod
  @TestData("{ \"scripts\": { \"build\": \"tsc\" } }", "npm run build")
  @TestData("{ \"scripts\": { \"test\": \"node test.js\" } }", "npm test")
  @TestData("{ \"scripts\": { \"test\": \"echo \\\"Error: no test specified\\\" && exit 1\" } }", "")
  @TestData("{ \"scripts\": { \"test\": \"node test.js || echo \\\"no test specified\\\"\" } }", "npm test")
  @TestData("{ \"scripts\": { \"build\": \"tsc && echo \\\"no test specified\\\"\" } }", "npm run build")
  @TestData("{ \"scripts\": { \"build\": 7 } }", "")
  @TestData("{ \"scripts\": { \"build\": \"\", \"test\": \"  \" } }", "")
  @TestData("{ \"scripts\": { \"build\": \" \", \"test\": \"node test.js\" } }", "npm test")
  @TestData("{ \"scripts\": [] }", "")
  @TestData("{ }", "")
  @TestData("{", "")
  public async findsOnlyTheScriptsThereAre(manifest: string, expected: string): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, "package.json"), manifest);

    Assert.areEqual(expected, (await CheckCommandReader.readAsync(folder.path)).all.join(", "));
  }

  @TestMethod
  @TestData("go.mod", "{ \"scripts\": { \"format\": \"prettier .\" } }", "go build ./..., go test ./...")
  @TestData("go.mod", "{ \"scripts\": { \"build\": \"\" } }", "go build ./..., go test ./...")
  @TestData("Cargo.toml", "{ \"scripts\": { \"test\": \"  \" } }", "cargo build, cargo test")
  @TestData("Cargo.toml", "{ \"scripts\": { \"build\": \"tsc && echo \\\"no test specified\\\"\" } }", "npm run build")
  @TestData("go.mod", "{ \"scripts\": { \"test\": \"echo \\\"Error: no test specified\\\" && exit 1\" } }", "go build ./..., go test ./...")
  @TestData("Cargo.toml", "{", "cargo build, cargo test")
  @TestData("Shop.sln", "{ }", "dotnet build, dotnet test")
  @TestData("go.mod", "{ \"scripts\": { \"test\": \"node test.js\" } }", "npm test")
  public async triesTheOtherToolsWhenAPackageHasNeitherScript(file: string, manifest: string, expected: string): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, file), "");
    writeFileSync(join(folder.path, "package.json"), manifest);

    Assert.areEqual(expected, (await CheckCommandReader.readAsync(folder.path)).all.join(", "));
  }

  @TestMethod
  @TestData("gone")
  @TestData("a file")
  public async findsNoneInAFolderItCantRead(name: string): Promise<void> {
    using folder = new TemporaryDataDirectory();
    writeFileSync(join(folder.path, "a file"), "text");

    const commands = await CheckCommandReader.readAsync(join(folder.path, name));

    Assert.areEqual("null null ", `${commands.build} ${commands.test} ${commands.key}${commands.place}`);
  }

  @TestMethod
  public async changesItsKeyWhenALinkLeadsElsewhereWithTheSameCommands(): Promise<void> {
    using one = new TemporaryDataDirectory("shop");
    using other = new TemporaryDataDirectory("shop");
    const link = `${one.path}-link`;
    for (const folder of [one, other])
      writeFileSync(join(folder.path, "package.json"), JSON.stringify({ scripts: { build: "tsc" } }));
    symlinkSync(one.path, link, "junction");
    const first = await CheckCommandReader.readAsync(link);
    const again = await CheckCommandReader.readAsync(link);
    const itself = await CheckCommandReader.readAsync(one.path);
    unlinkSync(link);
    symlinkSync(other.path, link, "junction");
    const moved = await CheckCommandReader.readAsync(link);

    Assert.areEqual(`${first.key} ${first.key}`, `${again.key} ${itself.key}`);
    Assert.areNotEqual(first.key, moved.key);
    Assert.areEqual(`${realpathSync(one.path)} ${realpathSync(other.path)}`, `${first.place} ${moved.place}`);
  }

  @TestMethod
  public async changesItsKeyWithEveryScriptAndFolder(): Promise<void> {
    using one = new TemporaryDataDirectory();
    using other = new TemporaryDataDirectory();
    const scripts = [
      { build: "tsc" }, { build: "tsc -b" }, { build: "tsc", prebuild: "node before.js" }, { "build": "tsc", "a=b": "c" }, { "build": "tsc", "a": "b=c" }
    ];
    const keys: string[] = [];
    for (const folder of [one, other])
      for (const value of scripts) {
        writeFileSync(join(folder.path, "package.json"), JSON.stringify({ scripts: value }));
        keys.push((await CheckCommandReader.readAsync(folder.path)).key);
      }
    writeFileSync(join(other.path, "package.json"), JSON.stringify({ version: "2.0.0", scripts: scripts.at(-1) }));

    Assert.areEqual(10, new Set(keys).size);
    Assert.areEqual(keys.at(-1), (await CheckCommandReader.readAsync(other.path)).key);
  }

  @TestMethod
  public namesEachCommandsStep(): void {
    Assert.areEqual("make,make check", new CheckCommands("make", "make check", "k", "/shop").steps.map(([, command]) => command).join());
    Assert.areEqual(Resources.workCheckBuild, new CheckCommands("make", null, "k", "/shop").steps.map(([name]) => name).join());
    Assert.areEqual(Resources.workCheckTests, new CheckCommands(null, "make check", "k", "/shop").steps.map(([name]) => name).join());
  }
}
