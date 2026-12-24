/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Writable } from "node:stream";

import { AngularSpecs } from "../../../parts/angular-specs.ts";
import { ProcessRunner } from "../../../processes/process-runner.ts";
import { Test } from "../../../test.ts";
import { JsonFields } from "../../../totals/json-fields.ts";
import { SeparateTestRun } from "./separate-test-run.fixture.ts";

export class AngularPartsFolder {
  public static readonly SPECS: readonly string[] = ["app/a.spec.ts", "app/b.spec.ts", "app/c.spec.ts"];
  public static readonly TIMES: Readonly<Record<string, number>> = { "app/c.spec.ts": 300 };

  public static readonly SLOW_LIST: string = "Window tests close to their time limit: 2\n"
    + "  7.5 s of 15.0 s: works (app/c.spec.ts)\n  28.0 s of 60.0 s: a <b> | works (app/a.spec.ts)\n";

  private static readonly TEST_TIMES: Readonly<Record<string, unknown>> = {
    "app/a.spec.ts": { fullName: "a <b> | works", duration: 28_000, meta: { limit: 60_000 } },
    "app/b.spec.ts": { duration: 6_999, meta: { limit: 15_000 } },
    "app/c.spec.ts": { duration: 7_500, meta: { limit: 15_000 } }
  };
  private static readonly PREFIX: string = "angular-parts-";
  private static readonly CLI_RUN: readonly string[] = ["_build", "cli-run.json"];
  private static readonly FAKE_CLI: string = [
    "const fs = process.getBuiltinModule(\"node:fs\");",
    "const path = process.getBuiltinModule(\"node:path\");",
    "const args = process.argv.slice(2);",
    "const build = path.join(\"..\", \"_build\");",
    "fs.mkdirSync(build, { recursive: true });",
    "fs.writeFileSync(path.join(build, \"cli-run.json\"), JSON.stringify({ args }));",
    "const at = args.findIndex(t => t === \"--output-file\" || t === \"--outputFile\");",
    "const included = args.flatMap((t, i) => t === \"--include\" ? [args[i + 1]] : []);",
    `const specs = included.length > 0 ? included : ${JSON.stringify(AngularPartsFolder.SPECS)};`,
    "const passed = { ancestorTitles: [], title: \"works\", fullName: \"works\", status: \"passed\" };",
    `const times = ${JSON.stringify(AngularPartsFolder.TEST_TIMES)};`,
    "const results = specs.map(t => ({ name: path.resolve(t), status: \"passed\", assertionResults: [{ ...passed, ...times[t] }] }));",
    "if (at >= 0) fs.writeFileSync(args[at + 1], JSON.stringify({ testResults: results }));",
    "fs.mkdirSync(path.join(build, \"angular-coverage\"), { recursive: true });",
    "const statements = { covered: 10, total: 10 };",
    "fs.writeFileSync(path.join(build, \"angular-coverage\", \"coverage-summary.json\"), JSON.stringify({ total: { statements } }));",
    ""
  ].join("\n");

  private readonly folders: string[] = [];

  public create(thresholds: Readonly<Record<string, unknown>>): string {
    const root = realpathSync(mkdtempSync(path.join(tmpdir(), AngularPartsFolder.PREFIX)));
    this.folders.push(root);
    AngularPartsFolder.write(root, "package-lock.json", "{}\n");
    AngularPartsFolder.write(root, "node_modules/.package-lock.json", "{}\n");
    AngularPartsFolder.write(root, "node_modules/@angular/cli/bin/ng.js", AngularPartsFolder.FAKE_CLI);
    AngularPartsFolder.write(root, "node_modules/vitest/vitest.mjs", AngularPartsFolder.FAKE_CLI);
    AngularPartsFolder.write(root, "node_modules/playwright/cli.js", "");
    mkdirSync(path.join(root, "src", "noldova.teamrun.window", "tests", "fixtures", "failure-screenshot"), { recursive: true });
    AngularPartsFolder.writeOptions(root, { include: ["app/**/*.spec.ts"], coverageReporters: ["text", "json-summary"], coverageThresholds: thresholds });
    AngularPartsFolder.SPECS.forEach((t, i) => AngularPartsFolder.write(root, `src/${t}`, "x".repeat((AngularPartsFolder.SPECS.length - i) * 10_000)));
    AngularPartsFolder.write(root, `src/${AngularSpecs.TIMES_FILE}`, JSON.stringify(AngularPartsFolder.TIMES));
    AngularPartsFolder.write(root, "parts/one/angular-blob.json", "[\"one\"]\n");
    AngularPartsFolder.write(root, "parts/two/angular-blob.json", "[\"two\"]\n");
    mkdirSync(path.join(root, "empty"));
    return root;
  }

  public async runAsync(root: string, args: readonly string[], environment: NodeJS.ProcessEnv = {}): Promise<SeparateTestRun> {
    let text = "";
    const output = new Writable({ write: (chunk, _encoding, done): void => { text += String(chunk); done(); } });
    const exitCode = await new Test(root, new ProcessRunner(), output, environment).runAsync(["angular", ...args]);
    return new SeparateTestRun(root, exitCode, text);
  }

  public static writeOptions(root: string, options: Readonly<Record<string, unknown>>): void {
    AngularPartsFolder.write(root, "src/angular.json", JSON.stringify({ projects: { teamrun: { architect: { test: { options } } } } }));
  }

  public static cliArguments(root: string): readonly string[] {
    const file = path.join(root, ...AngularPartsFolder.CLI_RUN);
    return JsonFields.parse(readFileSync(file, "utf8"), file).texts("args");
  }

  public remove(): void {
    for (const folder of this.folders.splice(0))
      rmSync(folder, { recursive: true, force: true });
  }

  private static write(root: string, name: string, text: string): void {
    const file = path.join(root, ...name.split("/"));
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}
