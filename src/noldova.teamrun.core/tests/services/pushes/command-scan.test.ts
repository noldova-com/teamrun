/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandScan, Resources } from "@noldova/teamrun.core";

@TestClass
export class CommandScanTests {
  private static pushesOf(command: string): string {
    return new CommandScan(command).pushes.map(t => t.join("+")).join(" ; ");
  }

  @TestMethod
  public findsAPushWhereACommandStarts(): void {
    for (const command of ["git push origin a", "cd x && git push origin a", "cd x\ngit push origin a", "ls | git push origin a", "(git push origin a)",
      "x=$(git.exe push origin a)", "echo \"$(git push origin a)\"", "if git push origin a; then echo; fi", "{ git push origin a; }", "! git push origin a",
      "if ($?) { git push origin a }", "$out = git push origin a", "A=1 B=2 git push origin a", "\"C:/Program Files/Git/cmd/git.exe\" push origin a",
      "& 'C:\\Git\\git.exe' push origin a", "git commit -m \"one\n\ntwo\" && git push origin a", "git commit -F - <<EOF\nDon't stop\nEOF\ngit push origin a"])
      Assert.areEqual("origin+a", CommandScanTests.pushesOf(command), command);
  }

  @TestMethod
  public findsAPushAfterALauncherWhoseOptionsItKnows(): void {
    for (const command of ["sudo git push origin a", "sudo -u dev --prompt=x -n /usr/bin/git push origin a", "env A=1 git push origin a", "env -u A -- git push origin a",
      "timeout 60 git push origin a", "timeout -k 5 60 git push origin a", "time git push origin a", "nohup git push origin a &", "command git push origin a",
      "exec git push origin a", "sudo env A=1 nice -n 5 git push origin a"])
      Assert.areEqual("origin+a", CommandScanTests.pushesOf(command), command);
  }

  @TestMethod
  public findsAPushInTheTextGivenToAShell(): void {
    for (const command of ["/bin/zsh -lc 'cd \"x y\" && git push origin a'", "bash -euo pipefail -c 'git push origin a'", "bash --norc -c \"git push origin a\" name",
      "pwsh -NoProfile -ExecutionPolicy Bypass -Command \"git push origin a\"", "powershell.exe -Command git push origin a", "cmd /d /c git push origin a",
      "cmd /c \"cd x && git push origin a\"", "eval git push origin a", "eval \"git push origin a\"", "sudo bash -c 'git push origin a'"])
      Assert.areEqual("origin+a", CommandScanTests.pushesOf(command), command);
  }

  @TestMethod
  public countsNothingWhereGitIsOnlyTextOrItCannotTell(): void {
    for (const command of ["echo git push origin a", "# git push origin a", "ls # git push origin a", "echo 'git push origin a'", "echo \"; git push origin a\"",
      "echo \"open\\\ngit push origin a", "git commit -m 'x\ngit push origin a\n'", "cat <<EOF\ngit push origin a\nEOF", "printf '%s' $(date) git push origin a",
      "args=(git push origin a)", "grep -r git push .", "man git push", "for x in git push; do echo $x; done", "sudo --unknown git push origin a", "sudo -i git push origin a",
      "command -v git push", "env -S 'git push origin a'", "xargs git push origin a", "ssh host git push origin a", "bash push.sh -c 'git push origin a'", "bash", "bash -c",
      "bash -c git push origin a", "sh -x", "eval", "timeout", "sudo", "$(which x) git push origin a", "", "git", "git -C", "git x\\"])
      Assert.areEqual("", CommandScanTests.pushesOf(command), command);
  }

  @TestMethod
  public takesOnlyGitsPushCommandThatPushes(): void {
    for (const command of ["git log --grep=push", "git log push", "git commit -m \"git push origin a\"", "git stash push -m x", "git -C push status", "git --help push",
      "git push --dry-run origin a", "git push origin a -n", "git push --delete origin a", "git push --help"])
      Assert.areEqual("", CommandScanTests.pushesOf(command), command);
    Assert.areEqual("origin+b", CommandScanTests.pushesOf("git -c user.name=x -C \"/a b\" --git-dir=/c --no-pager push origin b"));
    Assert.areEqual("origin+c", CommandScanTests.pushesOf("git push \\\n  origin c > log 2>&1"));
  }

  @TestMethod
  public findsTheFoldersCommandsEnter(): void {
    Assert.areEqual("a b,c,/d,e", new CommandScan("cd 'a b' && pushd c; git -C /d push; cd; git -C; echo cd no; bash -c 'cd e && ls'").folders.join());
  }

  @TestMethod
  public readsACommandsCharactersAFewTimesAtMostHoweverLongItIs(): void {
    const length = 20_000;
    const quote = "\"";
    const texts = [" ".repeat(length), "\n".repeat(length), "git ".repeat(length), "git -C ".repeat(length), "git push ".repeat(length), "cd\n".repeat(length),
      "a".repeat(length), quote.repeat(length + 1), "'\"".repeat(length), `${quote}${"\\\"".repeat(length)}`, `'${quote}${"a ".repeat(length)}`,
      "\\".repeat(length + 1), `${quote}${"\\\\\\\"' ".repeat(length)}`, "'\n".repeat(length), `bash -c '${"git ".repeat(length)}'`, "sudo ".repeat(length),
      "eval ".repeat(length), "cmd /c ".repeat(length), "A=1 ".repeat(length), "# git push\n".repeat(length), "a <<E\nE\n".repeat(length), "$(a) ".repeat(length),
      `a <<E\n${"git push\n".repeat(length)}`, "sudo -u ".repeat(length), "`a` ".repeat(length)];

    for (const text of texts) {
      const { reads } = new CommandScan(text);
      Assert.isTrue(reads >= text.length / 4 && reads <= text.length * 4, `${reads} reads of ${text.length} characters: ${text.slice(0, 20)}`);
    }
    Assert.isTrue(new CommandScan("$(".repeat(length)).reads <= Resources.commandDepthLimit * 4);
  }
}
