/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DataDirectory } from "@noldova/desktop.runtime";
import { LargeChatShape, LargeDatabaseCommand } from "@noldova/teamrun.runtime/development";

import { RecordingOutput } from "../../fixtures/recording-output.fixture.js";
import { SeededChat } from "../../fixtures/seeded-chat.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class LargeDatabaseCommandTests {
  private static readonly USAGE: string = "Usage: npm run seed:large -- --gigabytes <size>, with a size above 0, such as 10 or 2.5; the smallest database it writes is about 1 GB.\n";

  @TestMethod
  public async writesTheDatabaseIntoTheFolderTheVariableNames(): Promise<void> {
    using folder = new TemporaryDirectory();
    const data = folder.resolve("data");

    const exitCode = await LargeDatabaseCommandTests.create(folder, data, new RecordingOutput()).runAsync(["--gigabytes", "0.003"]);
    const seeded = await SeededChat.readAsync(new DataDirectory(data));

    Assert.areEqual(0, exitCode);
    Assert.isTrue(seeded.chats.length > 1);
    Assert.areEqual(seeded.chats.length * 8, seeded.messages.length);
  }

  @TestMethod
  public async printsTheUsageForArgumentsItDoesNotTake(): Promise<void> {
    using folder = new TemporaryDirectory();
    const data = folder.resolve("data");

    for (const commandArguments of [[], ["--pairs", "5"], ["--gigabytes"], ["--gigabytes", "1", "2"], ["--gigabytes", "0"], ["--gigabytes", "0.0"], ["--gigabytes", "-1"], ["--gigabytes", "ten"]]) {
      const output = new RecordingOutput();

      const exitCode = await LargeDatabaseCommandTests.create(folder, data, output).runAsync(commandArguments);

      Assert.areEqual(2, exitCode);
      Assert.areEqual(LargeDatabaseCommandTests.USAGE, output.text);
    }
    Assert.isFalse(existsSync(data));
  }

  @TestMethod
  public async saysWhyItRefusesASizeTheDiskHasNoRoomFor(): Promise<void> {
    using folder = new TemporaryDirectory();
    const data = folder.resolve("data");
    const output = new RecordingOutput();

    const exitCode = await LargeDatabaseCommandTests.create(folder, data, output).runAsync(["--gigabytes", "999999"]);

    Assert.areEqual(1, exitCode);
    Assert.isTrue(/^The database needs 1099998\.90 GB on the disk, and \d+\.\d\d GB is free\.\n$/u.test(output.text), output.text);
    Assert.isFalse(existsSync(new DataDirectory(data).locateModuleDatabase("teamrun")));
  }

  @TestMethod
  public async rejectsWithTheErrorOfAFolderItCannotWrite(): Promise<void> {
    using folder = new TemporaryDirectory();
    const file = folder.resolve("file");
    writeFileSync(file, "not a folder");

    await Assert.throwsAsync(() => LargeDatabaseCommandTests.create(folder, file, new RecordingOutput()).runAsync(["--gigabytes", "1"]), Error);
  }

  private static create(folder: TemporaryDirectory, data: string, output: RecordingOutput): LargeDatabaseCommand {
    const app = folder.resolve("app");
    mkdirSync(app, { recursive: true });
    writeFileSync(join(app, "package.json"), JSON.stringify({
      name: "fixture-app",
      desktop: { product: { name: "Fixture App", dataFolder: ".fixtures/app", dataDirectoryVariable: "FIXTURE_DATA_DIR" } }
    }));
    return new LargeDatabaseCommand(app, { FIXTURE_DATA_DIR: data }, folder.resolve("home"), output, [new LargeChatShape(1, 4, 1)]);
  }
}
