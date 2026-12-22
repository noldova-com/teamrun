/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import "@noldova/context.core";

import type { SpecPart } from "../parts/spec-part.ts";
import type { CheckedOutCode } from "../repository/checked-out-code.ts";
import { JsonFields } from "../totals/json-fields.ts";
import { TotalsException } from "../totals/totals.exception.ts";
import type { ICoverageProject } from "./interfaces/i-coverage-project.ts";

export class PackageTestPart {
  public static readonly FOLDER_SEGMENTS: readonly string[] = ["_build", "package-part"];

  private static readonly RESULT_FILE: string = "result.json";
  private static readonly COVERAGE_FOLDER: string = "coverage";
  private static readonly REPORT_EXTENSION: string = ".json";
  private static readonly FILE_PROTOCOL: string = "file:";
  private static readonly ENCODING: BufferEncoding = "utf8";

  private readonly folder: string;

  public constructor(folder: string) {
    this.folder = folder;
  }

  public async writeAsync(part: SpecPart, code: CheckedOutCode, resultFile: string, coverage: string, projects: readonly ICoverageProject[]): Promise<void> {
    await rm(this.folder, { recursive: true, force: true });
    await mkdir(path.join(this.folder, PackageTestPart.COVERAGE_FOLDER), { recursive: true });
    const result = JsonFields.record(JSON.parse(await readFile(resultFile, PackageTestPart.ENCODING)));
    await writeFile(path.join(this.folder, PackageTestPart.RESULT_FILE), JSON.stringify({ ...result, part: part.label, commit: code.commit, changes: code.changes }));
    let written = 0;
    for (const [file, entries] of await PackageTestPart.collectAsync(coverage, projects)) {
      const { project, name } = PackageTestPart.place(file, projects);
      const functions = [...entries].map(t => `{"functions":${t}}`).join(",");
      const hash = await PackageTestPart.hashAsync(file);
      await writeFile(path.join(this.folder, PackageTestPart.COVERAGE_FOLDER, `${++written}${PackageTestPart.REPORT_EXTENSION}`),
        `{"project":${JSON.stringify(project)},"name":${JSON.stringify(name)},"hash":${JSON.stringify(hash)},"entries":[${functions}]}`);
    }
  }

  public async readResultAsync(): Promise<JsonFields> {
    const file = path.join(this.folder, PackageTestPart.RESULT_FILE);
    if (!existsSync(file))
      throw new TotalsException(`${file} is missing, so this folder holds no part of the package tests.`);
    return JsonFields.parse(await readFile(file, PackageTestPart.ENCODING), file);
  }

  public async restoreCoverageAsync(target: string, prefix: string, projects: readonly ICoverageProject[]): Promise<void> {
    const folder = path.join(this.folder, PackageTestPart.COVERAGE_FOLDER);
    const real = new Map(projects.map(t => [t.name, PackageTestPart.locateReal(t.productionDirectory)]));
    for (const report of (await readdir(folder)).toSorted()) {
      const fields = JsonFields.parse(await readFile(path.join(folder, report), PackageTestPart.ENCODING), report);
      const file = path.join(real.get(fields.text("project")) ?? "", ...fields.text("name").split("/"));
      if (!existsSync(file) || await PackageTestPart.hashAsync(file) !== fields.text("hash"))
        throw new TotalsException(`${fields.text("project")}/${fields.text("name")} isn't the file the part measured, so its coverage can't be merged.`);
      const url = pathToFileURL(file).href;
      await writeFile(path.join(target, `${prefix}-${report}`), JSON.stringify({ result: fields.list("entries").map(t => ({ url, functions: JsonFields.read(t, "functions") })) }));
    }
  }

  private static async collectAsync(coverage: string, projects: readonly ICoverageProject[]): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
    const folders = projects.map(t => `${PackageTestPart.locateReal(t.productionDirectory)}${path.sep}`);
    const collected = new Map<string, Set<string>>();
    for (const report of (await readdir(coverage)).filter(t => t.endsWith(PackageTestPart.REPORT_EXTENSION)).toSorted()) {
      for (const script of JsonFields.parse(await readFile(path.join(coverage, report), PackageTestPart.ENCODING), report).objects("result")) {
        const url = script.text("url");
        if (!url.startsWith(PackageTestPart.FILE_PROTOCOL))
          continue;
        const file = fileURLToPath(url);
        if (!folders.some(t => file.startsWith(t)))
          continue;
        const entries = collected.get(file) ?? new Set<string>();
        entries.add(PackageTestPart.describe(script));
        collected.set(file, entries);
      }
    }
    return collected;
  }

  private static describe(script: JsonFields): string {
    return JSON.stringify(script.objects("functions").map(t => ({
      ranges: t.objects("ranges").map(u => ({ startOffset: u.count("startOffset"), endOffset: u.count("endOffset"), count: Math.min(1, u.count("count")) }))
    })));
  }

  private static place(file: string, projects: readonly ICoverageProject[]): { readonly project: string; readonly name: string } {
    for (const project of projects) {
      const folder = `${PackageTestPart.locateReal(project.productionDirectory)}${path.sep}`;
      if (file.startsWith(folder))
        return { project: project.name, name: file.slice(folder.length).replaceAll(path.sep, "/") };
    }
    throw new TotalsException(`${file} belongs to no package.`);
  }

  private static locateReal(directory: string): string {
    return existsSync(directory) ? realpathSync(directory) : directory;
  }

  private static async hashAsync(file: string): Promise<string> {
    return createHash("sha256").update(await readFile(file)).digest("hex");
  }
}
