/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";

import { ArchiveReader } from "../../archive.reader.ts";
import { PackageBuild } from "../../package-build.ts";
import { PackageException } from "../../package.exception.ts";
import { ProcessRunner } from "../../../processes/process-runner.ts";
import { NpmCommand } from "../../../toolchain/npm-command.ts";
import { JsonFields } from "../../../totals/json-fields.ts";

export class BuildSample {
  private static readonly PREFIX: string = "package-build-";
  private static readonly NAME: string = "sample";
  private static readonly VERSION: string = "0.0.1";
  private static readonly SCOPE: string = "@noldova/teamrun.";
  private static readonly FOLDER_START: string = "noldova.teamrun.";
  private static readonly VERSION_PLACEHOLDER: string = "__VERSION__";
  private static readonly ARCHIVES_FOLDER: string = "_packages";
  private static readonly ARCHIVE_START: string = "noldova-teamrun.";
  private static readonly ARCHIVE_PREFIX: string = "package/";
  private static readonly STALE_FOLDER: string = "stale";
  private static readonly MANIFEST_NAME: string = "package.json";
  private static readonly DEPENDENCY_FOLDER: string = "node_modules";
  private static readonly CACHE_FOLDER: string = "cache";
  private static readonly NO_REGISTRY: string = "http://localhost:9/";
  private static readonly PACK_ARGUMENTS: readonly string[] = ["pack", "--ignore-scripts", "--loglevel=error", "--pack-destination"];
  private static readonly PROJECT: Readonly<Record<string, unknown>> =
    { compilerOptions: { target: "es2022", module: "es2022", strict: true, skipLibCheck: true, types: [] }, files: ["index.ts"] };

  private readonly root: string = mkdtempSync(path.join(tmpdir(), BuildSample.PREFIX));
  private readonly runner: ProcessRunner = new ProcessRunner();
  private environment: NodeJS.ProcessEnv;

  public constructor(environment: NodeJS.ProcessEnv) {
    this.environment = environment;
    BuildSample.writeJson(path.join(this.root, BuildSample.MANIFEST_NAME), { name: BuildSample.NAME, version: BuildSample.VERSION, teamrun: { protocolVersion: "0.1" } });
    BuildSample.writeJson(path.join(this.root, "package-lock.json"),
      { name: BuildSample.NAME, version: BuildSample.VERSION, lockfileVersion: 3, requires: true, packages: { "": { name: BuildSample.NAME, version: BuildSample.VERSION } } });
    BuildSample.writeJson(path.join(this.root, "tsconfig-base.json"), {});
    writeFileSync(path.join(this.root, "LICENSE"), "License\n");
  }

  public leaveRegistry(): void {
    this.environment = { ...this.environment, npm_config_registry: BuildSample.NO_REGISTRY, npm_config_cache: path.join(this.root, BuildSample.CACHE_FOLDER), npm_config_fetch_retries: "0" };
  }

  public writeInstalled(name: string, version: string): void {
    const folder = this.locateInstalled(name);
    mkdirSync(folder, { recursive: true });
    BuildSample.writeJson(path.join(folder, BuildSample.MANIFEST_NAME), { name, version });
  }

  public linkInstalled(name: string): void {
    const target = path.join(this.root, "linked");
    mkdirSync(target, { recursive: true });
    mkdirSync(path.dirname(this.locateInstalled(name)), { recursive: true });
    symlinkSync(target, this.locateInstalled(name), "junction");
  }

  public isInstalled(name: string): boolean {
    return existsSync(this.locateInstalled(name));
  }

  public writePackage(id: string, dependencies: readonly string[], value: number, peers: Readonly<Record<string, string>> = {}, optional: readonly string[] = []): void {
    const source = this.locateSource(id);
    mkdirSync(path.join(source, "api"), { recursive: true });
    BuildSample.writeJson(path.join(source, "..", BuildSample.MANIFEST_NAME), {
      name: `${BuildSample.SCOPE}${id}`, version: BuildSample.VERSION_PLACEHOLDER, private: true,
      dependencies: Object.fromEntries(dependencies.map(t => [`${BuildSample.SCOPE}${t}`, BuildSample.VERSION_PLACEHOLDER])),
      peerDependencies: peers, peerDependenciesMeta: Object.fromEntries(optional.map(t => [t, { optional: true }]))
    });
    BuildSample.writeJson(path.join(source, "tsconfig.json"), BuildSample.PROJECT);
    writeFileSync(path.join(source, "index.ts"), `export const value: number = ${value};\n`);
    writeFileSync(path.join(source, "api", "index.d.ts"), "export declare const value: number;\n");
  }

  public writeFields(id: string, fields: Readonly<Record<string, unknown>>): void {
    const file = path.join(this.locateSource(id), "..", BuildSample.MANIFEST_NAME);
    BuildSample.writeJson(file, { ...JsonFields.record(JSON.parse(readFileSync(file, "utf8"))), ...fields });
  }

  public writeSource(id: string, text: string): void {
    writeFileSync(path.join(this.locateSource(id), "index.ts"), text);
  }

  public writeDeclaration(id: string, name: string): void {
    writeFileSync(path.join(this.locateSource(id), "api", name), "export declare const more: number;\n");
  }

  public removeDeclaration(id: string, name: string): void {
    rmSync(path.join(this.locateSource(id), "api", name));
  }

  public readInstalled(id: string): ReadonlyMap<string, string> {
    const folder = this.locateInstalled(`${BuildSample.SCOPE}${id}`);
    const files = readdirSync(folder, { recursive: true, encoding: "utf8" }).filter(t => statSync(path.join(folder, t)).isFile());
    return new Map(files.map((t): [string, string] => [t.split(path.sep).join("/"), readFileSync(path.join(folder, t), "utf8")]));
  }

  public async readPackedAsync(id: string): Promise<ReadonlyMap<string, string>> {
    const archive = path.join(this.root, BuildSample.ARCHIVES_FOLDER, `${BuildSample.ARCHIVE_START}${id}-${BuildSample.VERSION}.tgz`);
    const files = await new ArchiveReader().readAsync(archive);
    return new Map([...files].map(([name, content]): [string, string] => [name.slice(BuildSample.ARCHIVE_PREFIX.length), content.toString("utf8")]));
  }

  public async packStaleAsync(id: string, peer: string): Promise<void> {
    const folder = path.join(this.root, BuildSample.STALE_FOLDER);
    mkdirSync(folder, { recursive: true });
    BuildSample.writeJson(path.join(folder, BuildSample.MANIFEST_NAME),
      { name: `${BuildSample.SCOPE}${id}`, version: BuildSample.VERSION, peerDependencies: { [`${BuildSample.SCOPE}${peer}`]: "0.0.0" } });
    const archives = path.join(this.root, BuildSample.ARCHIVES_FOLDER);
    mkdirSync(archives, { recursive: true });
    const result = await new NpmCommand(this.runner, this.environment).runAsync([...BuildSample.PACK_ARGUMENTS, archives], folder);
    if (!result.isSuccessful)
      throw new PackageException(result.text);
    rmSync(folder, { recursive: true, force: true });
  }

  public async buildAsync(): Promise<string> {
    let text = "";
    await new PackageBuild(this.root, this.runner, this.environment).buildAsync(new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } }));

    return text.split("\n").filter(t => t.length > 0).sort().join(", ");
  }

  public async rebuildAsync(names: readonly string[]): Promise<string> {
    const built = await new PackageBuild(this.root, this.runner, this.environment)
      .rebuildAsync(names.map(t => `${BuildSample.SCOPE}${t}`), new Writable({ write: (_chunk, _encoding, done): void => done() }));

    return [...built].map(([name, isBuilt]) => `${name.slice(BuildSample.SCOPE.length)}: ${isBuilt ? "built" : "reused"}`).sort().join(", ");
  }

  public remove(): void {
    rmSync(this.root, { recursive: true, force: true });
  }

  private locateSource(id: string): string {
    return path.join(this.root, "src", `${BuildSample.FOLDER_START}${id}`, "src");
  }

  private locateInstalled(name: string): string {
    return path.join(this.root, BuildSample.DEPENDENCY_FOLDER, ...name.split("/"));
  }

  private static writeJson(file: string, value: unknown): void {
    writeFileSync(file, JSON.stringify(value));
  }
}
