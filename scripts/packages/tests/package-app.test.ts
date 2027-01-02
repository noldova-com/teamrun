/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PassThrough } from "node:stream";
import { text } from "node:stream/consumers";
import { afterEach, beforeEach, describe, it } from "node:test";

import { PackageApp } from "../../package-app.ts";
import { ProcessRunner } from "../../processes/process-runner.ts";
import { RunningProcess } from "../../processes/running-process.ts";
import { TemporaryFolder } from "../../processes/temporary-folder.ts";
import { MadeArchive } from "./fixtures/made-archive.fixture.ts";

describe("PackageApp", () => {
  const folders = new TemporaryFolder();
  let root: string;
  let calls: (readonly string[])[];
  let commands: string[];
  let exitCode: number | null;

  beforeEach(async () => {
    root = await folders.createAsync(process.platform, "teamrun-package-app-test-");
    calls = [];
    commands = ["/usr/bin/other"];
    exitCode = 0;
  });

  afterEach(() => folders.removeAsync(root));

  class BuildStandIn extends ProcessRunner {
    private readonly act: () => Promise<void>;

    public constructor(act: () => Promise<void>) {
      super();
      this.act = act;
    }

    public override async runAsync(_command: string, commandArguments: readonly string[]): Promise<number | null> {
      calls.push(commandArguments.slice(1));
      await this.act();
      return exitCode;
    }
  }

  const resources = (): string => path.join(root, "_build", "package", "out", "unpacked", "resources");

  const packAsync = async (files: object, beside: readonly string[] = []): Promise<void> => {
    await mkdir(resources(), { recursive: true });
    await MadeArchive.writeAsync(path.join(resources(), "app.asar"), files);
    for (const file of beside) {
      await mkdir(path.dirname(path.join(resources(), file)), { recursive: true });
      await writeFile(path.join(resources(), file), "");
    }
  };

  const runAsync = async (args: readonly string[], act: () => Promise<void>): Promise<{ readonly code: number; readonly told: string }> => {
    const output = new PassThrough();
    const code = await new PackageApp(root, new BuildStandIn(act), () => commands.map((t, index) => new RunningProcess(index + 1, t)), output).runAsync(args);
    output.end();
    return { code, told: await text(output) };
  };

  const module = { node_modules: { files: { ws: { files: { "index.js": { size: 1, offset: "0" } } } } } };

  it("passes a packaged app without speech and hands every argument on", async () => {
    const { code, told } = await runAsync(["package", "--signed", "x y"], () => packAsync(module, ["app.asar.unpacked/a.node"]));

    assert.equal(code, 0);
    assert.deepEqual(calls, [["package", "--signed", "x y"]]);
    assert.match(told, /holds no speech library and no model among its \d+ files/u);
  });

  it("refuses a model that came into the archive only with the packaging", async () => {
    const { code, told } = await runAsync(["package"], () => packAsync({ ...module, voice: { files: { "encoder.int8.onnx": { size: 1, offset: "1" } } } }));

    assert.equal(code, 1);
    assert.match(told, /\/voice\/encoder\.int8\.onnx/u);
  });

  for (const file of ["app.asar.unpacked/node_modules/sherpa-onnx-linux-x64/sherpa-onnx.node", "libonnxruntime.so", "voice/model.onnx"])
    it(`refuses ${file} beside the archive`, async () => {
      assert.equal((await runAsync(["package"], () => packAsync(module, [file]))).code, 1);
    });

  it("refuses an app whose archive is missing or lists nothing", async () => {
    await mkdir(resources(), { recursive: true });
    assert.equal((await runAsync(["package"], () => Promise.resolve())).code, 1);
    assert.equal((await runAsync(["package"], () => packAsync({}))).code, 1);
    await writeFile(path.join(resources(), "app.asar"), "");
    assert.equal((await runAsync(["package"], () => Promise.resolve())).code, 1);
  });

  it("gives a failed build's exit code without looking at the app", async () => {
    exitCode = 3;
    assert.equal((await runAsync(["package"], () => Promise.resolve())).code, 3);
    assert.equal((await runAsync(["package-smoke"], () => Promise.resolve())).code, 3);
    exitCode = null;
    assert.equal((await runAsync(["package"], () => Promise.resolve())).code, 1);
  });

  it("passes a check of the packaged app during which no speech process started, with one of another app running all along", async () => {
    commands.push("/other/run-voice-engine.js /voice");

    const { code, told } = await runAsync(["package-smoke", "--deb"], () => Promise.resolve());

    assert.equal(code, 0);
    assert.deepEqual(calls, [["package-smoke", "--deb"]]);
    assert.match(told, /No speech process started in 2 samples/u);
  });

  it("refuses a speech process that started during the check, and tells its id without its command line", async () => {
    const { code, told } = await runAsync(["package-smoke"], () => {
      commands.push("/opt/TeamRun/teamrun /opt/TeamRun/run-voice-engine.js /voice");
      return Promise.resolve();
    });

    assert.equal(code, 1);
    assert.match(told, /speech process started .*, as process 2\.\n$/u);
  });
});
