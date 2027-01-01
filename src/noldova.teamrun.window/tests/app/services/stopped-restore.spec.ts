/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FilesNotPutBack, UnusedCheckpoints, UnusedCheckpointsFinishOutcome, UnusedCheckpointsFinishResult } from "@noldova/teamrun.protocol";

import type { ConfirmRequest } from "../../../src/app/models/confirm-request";
import { StoppedRestore } from "../../../src/app/services/stopped-restore";
import { Resources } from "../../../src/resources";

describe("StoppedRestore", () => {
  const megabyte = 1024 * 1024;
  const restore = new StoppedRestore(new UnusedCheckpoints("p1", "/work/trail-site", 212 * megabyte, true));
  const own = ".~63d16b4e03773ddc";
  const loss = "Files that are only in these checkpoints (212 MB) are lost for good.";
  const failureOf = (outcome: UnusedCheckpointsFinishOutcome, paths: readonly string[] = []): ConfirmRequest => {
    const failure = restore.failureOf(new UnusedCheckpointsFinishResult(outcome, paths));
    if (Object.isNull(failure))
      throw new Error("It asks nothing.");
    return failure;
  };
  const deleteTextOf = (outcome: UnusedCheckpointsFinishOutcome, paths: readonly string[] = []): string =>
    restore.deleteQuestionOf(new UnusedCheckpointsFinishResult(outcome, paths)).text;

  it("names the files in the way, three at most", () => {
    const textOf = (paths: readonly string[]): string => failureOf(UnusedCheckpointsFinishOutcome.Blocked, paths).text;
    const many = ["menu.html", "images/map.png", "images/harbor.png", ...Array.from({ length: 12 }, (_, index) => `${index}.txt`)];

    expect([textOf(["menu.html"]), textOf(many.slice(0, 2)), textOf(many.slice(0, 3)), textOf(many)]).toEqual([
      "TeamRun can't put back this file in the folder “trail-site”: menu.html. Close the programs that use it. Then try again.",
      "TeamRun can't put back these files in the folder “trail-site”: menu.html, images/map.png. Close the programs that use them. Then try again.",
      "TeamRun can't put back these files in the folder “trail-site”: menu.html, images/map.png, images/harbor.png. Close the programs that use them. Then try again.",
      "TeamRun can't put back these files in the folder “trail-site”: menu.html, images/map.png, images/harbor.png and 12 more. Close the programs that use them. Then try again."
    ]);
  });

  it("says what to do about each other cause, and offers no other try when its notes can't be read", () => {
    const { OwnFolderLeft, FolderMissing, OtherFolder, Unreadable } = UnusedCheckpointsFinishOutcome;
    const failures = [failureOf(OwnFolderLeft, [own]), failureOf(FolderMissing), failureOf(OtherFolder), failureOf(Unreadable)];

    expect(failures.map(t => t.text)).toEqual([
      `TeamRun is done with the files in the folder “trail-site”, but it can't remove its own folder “${own}” there. Close the programs that use it. Then try again.`,
      "TeamRun can't find the folder “trail-site”. If it's on another drive, connect the drive. If you moved it, move it back. Then try again.",
      "The folder “trail-site” isn't the one TeamRun was putting files back in. If you moved that one, move it back. Then try again.",
      "TeamRun can't read its notes about the folder “trail-site”, so it can't finish."
    ]);
    expect(failures.map(t => t.confirmLabel)).toEqual([Resources.tryAgainLabel, Resources.tryAgainLabel, Resources.tryAgainLabel, null]);
    expect(failures.every(t => t.title === "TeamRun couldn't finish" && t.otherLabel === "Delete anyway…" && !t.danger)).toBe(true);
  });

  it("says before a delete what stays and what is lost, for each cause", () => {
    const { Blocked, OwnFolderLeft, FolderMissing, OtherFolder, Unreadable } = UnusedCheckpointsFinishOutcome;
    const question = restore.deleteQuestionOf(new UnusedCheckpointsFinishResult(Blocked, ["menu.html"]));

    expect([question.title, question.confirmLabel, question.otherLabel, question.danger])
      .toEqual(["Delete these checkpoints without finishing?", "Delete", null, true]);
    expect(question.text).toBe("The folder “trail-site” stays as it is now, with only some files put back. The files TeamRun had moved aside go into a new folder in it, "
      + `“Files not put back”. ${loss}`);
    const gone = "TeamRun can't find the folder “trail-site”. TeamRun had moved some of your files aside. "
      + `They may still be in it, in a folder whose name starts with “.~”. ${loss}`;
    expect([deleteTextOf(OwnFolderLeft, [own]), deleteTextOf(FolderMissing), deleteTextOf(OtherFolder), deleteTextOf(Unreadable)]).toEqual([
      `TeamRun is done with the files in the folder “trail-site”. Its own folder “${own}” may stay there. ${loss}`,
      gone,
      gone,
      `The folder “trail-site” stays as it is now. Some files may not be put back. The files TeamRun had moved aside stay there too, in a folder whose name starts with “.~” or in “Files not put back”. ${loss}`
    ]);
  });

  it("asks nothing after a restore that ended, and names the files it couldn't put back", () => {
    const { Finished, Undone, NotStopped, Kept } = UnusedCheckpointsFinishOutcome;
    const doneOf = (...paths: readonly string[]): string | null =>
      StoppedRestore.doneOf(new UnusedCheckpointsFinishResult(Finished, [], [new FilesNotPutBack("Files not put back", paths)]));
    const textOf = (words: string): string => `All files are put back. ${words} in the folder “Files not put back”. You can delete these checkpoints now.`;

    expect([Finished, Undone, NotStopped, Kept].map(t => restore.failureOf(new UnusedCheckpointsFinishResult(t)))).toEqual([null, null, null, null]);
    expect([NotStopped, Kept].map(t => StoppedRestore.doneOf(new UnusedCheckpointsFinishResult(t)))).toEqual([null, null]);
    expect(StoppedRestore.doneOf(new UnusedCheckpointsFinishResult(Finished))).toBe("All files are put back. You can delete these checkpoints now.");
    expect(StoppedRestore.doneOf(new UnusedCheckpointsFinishResult(Undone)))
      .toBe("TeamRun couldn't put back all files, so it undid what it had started. You can delete these checkpoints now.");
    expect([doneOf(), doneOf("a"), doneOf("a", "b"), doneOf("a", "b", "c"), doneOf("a", "b", "c", "d"), doneOf("a", "b", "c", "d", "e")]).toEqual([
      textOf("Other versions of some files are"), textOf("Another version of a is"), textOf("Other versions of a and b are"),
      textOf("Other versions of a, b and c are"),
      textOf("Other versions of a, b, c and 1 more file are"), textOf("Other versions of a, b, c and 2 more files are")
    ]);
  });

  it("says that files another app saved are still where it saved them, also beside a folder of files not put back", () => {
    const textOf = (...folders: readonly FilesNotPutBack[]): string => Resources.formatNotPutBack(folders);
    const saved = "Another app saved";
    const meanwhile = "while TeamRun was putting files back.";
    const inFolder = "Another version of a is in the folder “Files not put back”.";

    expect([textOf(new FilesNotPutBack(".", [])), textOf(new FilesNotPutBack(".", ["a"])), textOf(new FilesNotPutBack(".", ["a", "b", "c", "d"])),
      textOf(new FilesNotPutBack("Files not put back", ["a"]), new FilesNotPutBack(".", ["b"])),
      textOf(new FilesNotPutBack("Files not put back", ["a"]), new FilesNotPutBack(".", ["b", "c"]))]).toEqual([
      `${saved} some files ${meanwhile} They're still where that app saved them.`, `${saved} a ${meanwhile} It's still where that app saved it.`,
      `${saved} a, b, c and 1 more file ${meanwhile} They're still where that app saved them.`,
      `${inFolder} ${saved} b ${meanwhile} It's still where that app saved it.`,
      `${inFolder} ${saved} b and c ${meanwhile} They're still where that app saved them.`
    ]);
    expect(Resources.formatUnusedDeleted([new FilesNotPutBack(".", ["a"])], []))
      .toBe(`Checkpoints deleted. ${saved} a ${meanwhile} It's still where that app saved it.`);
    expect(Resources.formatUnusedDeleted([new FilesNotPutBack("Files not put back", ["a"]), new FilesNotPutBack(".", ["b", "c"])], []))
      .toBe(`Checkpoints deleted. ${inFolder} ${saved} b and c ${meanwhile} They're still where that app saved them.`);
  });
});
