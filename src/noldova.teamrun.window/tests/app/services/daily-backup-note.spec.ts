/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DailyBackup, EventName, KeptBackup, MethodName } from "@noldova/teamrun.protocol";

import { DailyBackupNote } from "../../../src/app/services/daily-backup-note";
import { TimeFormatService } from "../../../src/app/services/time-format.service";
import { Resources } from "../../../src/resources";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("DailyBackupNote", () => {
  const madeAt = new Date(2026, 11, 22, 17, 20).toISOString();
  const made = new DailyBackup("/data/backups/b.sqlite", madeAt, 1_288_490_189, null);
  const none = new DailyBackup(null, null, null, null);
  let context: FakeWindowPartContext;

  const start = async (backup: DailyBackup): Promise<void> => {
    context = new FakeWindowPartContext().answer(MethodName.DailyBackupRead, () => backup.toJson());
    TimeFormatService.register(context);
    DailyBackupNote.register(context);
    await Wait.until(() => expect(context.settingNotes.has(Resources.dailyBackupSetting)).toBe(true));
  };
  const note = (): string | null | undefined => context.settingNotes.get(Resources.dailyBackupSetting);

  afterEach(() => {
    DailyBackupNote.release(context);
    TimeFormatService.release(context);
  });

  it("says when the last backup was made and how large it is", async () => {
    await start(made);

    expect(note()).toBe("Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB.");
  });

  it("says there is no backup yet", async () => {
    await start(none);

    expect(note()).toBe("No backup yet.");
  });

  it("says why the last try made none, before the backup that is kept", async () => {
    await start(new DailyBackup(made.file, made.madeAt, made.size, "The backup couldn't be made."));

    expect(note()).toBe("The backup couldn't be made. Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB.");
  });

  it("says how many older backups are kept and how large they are together, with a button that lets go those that can be", async () => {
    const one = new KeptBackup("a", madeAt, 1_288_490_189, "/data/backups/a.sqlite");
    const unread = new KeptBackup(null, madeAt, 1_288_490_189, "/data/backups/c.sqlite");
    const seen: (string | boolean | null | undefined)[][] = [];
    for (const kept of [[one], [one, one, unread], [unread], []]) {
      await start(new DailyBackup(made.file, made.madeAt, made.size, kept.length === 0 ? null : "Some data is missing.", kept));
      const action = context.settingNoteActions.get(Resources.dailyBackupSetting);
      seen.push([note(), action?.title, action?.command, DailyBackupNote.canLetGo(context), DailyBackupNote.hasKept(context)]);
      DailyBackupNote.release(context);
      seen.push([DailyBackupNote.canLetGo(context), DailyBackupNote.hasKept(context)]);
    }

    const last = "Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB.";
    expect(seen).toEqual([
      [`Some data is missing. The older backup takes 1.2 GB. ${last}`, "Let it go", "teamrun.letBackupsGo", true, true], [false, false],
      [`Some data is missing. The 3 older backups take 3.6 GB. ${last}`, "Let them go", "teamrun.letBackupsGo", true, true], [false, false],
      [`Some data is missing. The older backup takes 1.2 GB. ${last}`, "Show in folder", "teamrun.showKeptBackup", false, true], [false, false],
      [last, undefined, undefined, false, false], [false, false]
    ]);
  });

  it("doesn't say there is no backup yet while older ones are kept", async () => {
    const unread = new KeptBackup(null, madeAt, 1_288_490_189, "/data/backups/c.sqlite");
    await start(new DailyBackup(null, null, null, "3 are kept, so no new one is made.", [unread], madeAt));

    expect(note()).toBe("3 are kept, so no new one is made. They take 1.2 GB.");
  });

  it("reads it again after each try and when the runtime starts again, and keeps the line when a read fails", async () => {
    await start(none);
    context.answer(MethodName.DailyBackupRead, () => made.toJson());
    context.emit(EventName.DailyBackupChanged, null);
    await Wait.until(() => expect(note()).toBe("Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB."));
    context.fail(MethodName.DailyBackupRead, "The runtime is gone.");
    DailyBackupNote.reload(context);
    await Wait.until(() => expect(context.count(MethodName.DailyBackupRead)).toBe(3));

    expect(note()).toBe("Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB.");
  });

  it("shows the newest read's answer when an older one comes later", async () => {
    await start(none);
    const shown = vi.spyOn(context, "setSettingNote");
    let answerOlder = (): void => undefined;
    const older = new Promise<void>(resolve => {
      answerOlder = resolve;
    });
    context.answer(MethodName.DailyBackupRead, () => older.then(() => none.toJson()));
    DailyBackupNote.reload(context);
    context.answer(MethodName.DailyBackupRead, () => made.toJson());
    DailyBackupNote.reload(context);
    await Wait.until(() => expect(note()).toBe("Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB."));
    answerOlder();
    DailyBackupNote.reload(context);
    await Wait.until(() => expect(shown).toHaveBeenCalledTimes(2));

    expect(shown.mock.calls.map(t => t[1])).toEqual(["Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB.", "Last backup: Dec 22, 2026, 5:20 PM, 1.2 GB."]);
  });

  it("writes the time again in the format the person chooses", async () => {
    await start(made);
    context.changeSetting(Resources.dateTimeFormatSetting, "yyyy-MM-dd HH:mm");

    expect(note()).toBe("Last backup: 2026-12-22 17:20, 1.2 GB.");
  });

  it("shows nothing before the first answer, and listens to nothing once released", async () => {
    context = new FakeWindowPartContext().fail(MethodName.DailyBackupRead, "The runtime is gone.");
    DailyBackupNote.register(context);
    await Wait.until(() => expect(context.count(MethodName.DailyBackupRead)).toBe(1));
    context.changeSetting(Resources.dateTimeFormatSetting, "yyyy");
    DailyBackupNote.release(context);
    DailyBackupNote.reload(context);

    expect([context.settingNotes.size, context.events, context.watchedSettings, context.count(MethodName.DailyBackupRead)]).toEqual([0, [], [], 1]);
  });
});
