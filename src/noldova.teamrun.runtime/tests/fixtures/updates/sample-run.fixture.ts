/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DataDirectory, type IModuleSettings, ModuleDatabase } from "@noldova/desktop.runtime";
import { HostedMigrations, RuntimePart } from "@noldova/teamrun.runtime";

import { CheckpointsModule } from "../checkpoints-module.fixture.js";
import { DeclaredSettings } from "../declared-settings.fixture.js";
import { RecordingOutput } from "../recording-output.fixture.js";
import { RecordingPartContext } from "../recording-part-context.fixture.js";
import { SampleAdapter } from "./sample-adapter.fixture.js";
import { SampleMethods } from "./sample-methods.fixture.js";

export class SampleRun implements AsyncDisposable {
  public static readonly moduleId: string = "teamrun";

  public readonly claude: SampleAdapter;
  public readonly codex: SampleAdapter;
  public readonly context: RecordingPartContext;
  public readonly methods: SampleMethods;
  private readonly database: ModuleDatabase;
  private readonly checkpoints: CheckpointsModule | null;
  private readonly part: RuntimePart;

  private constructor(folder: string, database: ModuleDatabase, checkpoints: CheckpointsModule | null, settings: IModuleSettings,
    testStarted: number, services?: ReadonlyMap<string, object>) {
    this.claude = new SampleAdapter("claude", "Claude");
    this.codex = new SampleAdapter("codex", "Codex");
    this.context = new RecordingPartContext(folder, database, folder, checkpoints?.services ?? services);
    this.context.settings = settings;
    this.methods = new SampleMethods(this.context, testStarted);
    this.database = database;
    this.checkpoints = checkpoints;
    this.part = new RuntimePart(SampleAdapter.registriesOf([this.claude, this.codex]), "1.2.3");
  }

  public static async startAsync(root: string, settings: IModuleSettings = new DeclaredSettings(), testStarted: number = Date.now(),
    services?: ReadonlyMap<string, object>): Promise<SampleRun> {
    const directory = new DataDirectory(root);
    const database = await ModuleDatabase.openAsync(directory, SampleRun.moduleId, HostedMigrations.all, new Date(), new RecordingOutput());
    const folder = directory.locateModuleFolder(SampleRun.moduleId);
    const checkpoints = Object.isUndefined(services) ? await CheckpointsModule.startAsync() : null;
    const run = new SampleRun(folder, database, checkpoints, settings, testStarted, services);
    await run.part.activateAsync(run.context);
    return run;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.part.deactivateAsync();
    await this.checkpoints?.[Symbol.asyncDispose]();
    this.database[Symbol.dispose]();
  }
}
