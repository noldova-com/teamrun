/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";
import { afterEach, describe, it } from "node:test";

import "@noldova/context.core";

import { PackageBuild } from "../package-build.ts";
import { PackageBuilder } from "../package-builder.ts";
import { ProcessResult } from "../../processes/process-result.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { JsonFields } from "../../totals/json-fields.ts";

const folders: string[] = [];

const NPM = "npm-cli.js";
const PACK = "pack";
const INSTALL = "install";
const ARCHIVE_EXTENSION = ".tgz";
const SCOPE = "@noldova/";

class PackingRunner extends ProcessRunner {
  public readonly installs: string[] = [];

  private readonly root: string;
  private packs: number = 0;

  public constructor(root: string) {
    super();
    this.root = root;
  }

  public override async captureAsync(_command: string, commandArguments: readonly string[], directory: string): Promise<ProcessResult> {
    const [first, second, ...rest] = commandArguments;
    if (first === NPM && second === PACK)
      this.pack(directory, rest[rest.length - 1] ?? "");
    else if (first === NPM && second === INSTALL)
      this.install(rest.filter(t => t.endsWith(ARCHIVE_EXTENSION)));
    else if (second !== PackageBuilder.INPUTS_OPTION)
      mkdirSync(second ?? "", { recursive: true });
    return new ProcessResult(0, "", "");
  }

  private pack(output: string, destination: string): void {
    const manifest = JsonFields.record(JSON.parse(readFileSync(path.join(output, "package.json"), "utf8")));
    const name = String(manifest["name"]);
    this.packs++;
    writeFileSync(path.join(destination, `${name.replace(SCOPE, "noldova-")}-${String(manifest["version"])}${ARCHIVE_EXTENSION}`), `${name} ${this.packs}`);
  }

  private install(archives: readonly string[]): void {
    const names = archives.map(t => readFileSync(t, "utf8").split(" ")[0] ?? "");
    for (const name of names)
      mkdirSync(path.join(this.root, "node_modules", ...name.split("/")), { recursive: true });
    this.installs.push(names.map(t => t.slice(`${SCOPE}teamrun.`.length)).sort().join(" "));
  }
}

const writePackage = (root: string, id: string, dependencies: readonly string[], declarations: string): void => {
  const folder = path.join(root, "src", `noldova.teamrun.${id}`);
  mkdirSync(path.join(folder, "src", "api"), { recursive: true });
  mkdirSync(path.join(folder, "scripts"), { recursive: true });
  writeFileSync(path.join(folder, "package.json"), JSON.stringify({
    name: `${SCOPE}teamrun.${id}`, version: "__VERSION__", private: true,
    dependencies: Object.fromEntries(dependencies.map(t => [`${SCOPE}teamrun.${t}`, "__VERSION__"]))
  }));
  writeFileSync(path.join(folder, "src", "api", "index.d.ts"), declarations);
  writeFileSync(path.join(folder, "scripts", "build.ts"), "export {};\n");
};

const createRoot = (): string => {
  const root = mkdtempSync(path.join(tmpdir(), "package-build-"));
  folders.push(root);
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "sample", version: "0.0.1", teamrun: { protocolVersion: "0.1" } }));
  writeFileSync(path.join(root, "package-lock.json"), "{}");
  writeFileSync(path.join(root, "tsconfig-base.json"), "{}");
  writeFileSync(path.join(root, "LICENSE"), "License\n");
  writePackage(root, "a", [], "export declare const a: number;\n");
  writePackage(root, "c", [], "export declare const c: number;\n");
  writePackage(root, "b", ["a", "c"], "export declare const b: number;\n");
  return root;
};

const buildAsync = async (root: string): Promise<readonly string[]> => {
  const runner = new PackingRunner(root);
  await new PackageBuild(root, runner, { npm_execpath: NPM }).buildAsync(new Writable({ write: (_chunk, _encoding, done) => done() }));
  return runner.installs;
};

describe("PackageBuild", () => {
  afterEach(() => {
    for (const folder of folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  });

  it("installs, before a package whose dependencies it just packed, only the archives it packed or found current, never one an earlier build left stale", async () => {
    const root = createRoot();
    assert.deepEqual(await buildAsync(root), ["a c", "a b c"]);

    writePackage(root, "a", [], "export declare const a: string;\n");
    writePackage(root, "b", ["a", "c"], "export declare const b: string;\n");

    assert.deepEqual(await buildAsync(root), ["a c", "a b c"]);
  });
});
