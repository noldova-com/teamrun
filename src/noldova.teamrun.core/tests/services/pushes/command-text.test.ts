/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CommandText, Resources } from "@noldova/teamrun.core";

@TestClass
export class CommandTextTests {
  private static commandsOf(text: string): string {
    return new CommandText(text).commands.map(t => t.join("+")).join(" ; ");
  }

  @TestMethod
  public givesTheWordsOfEachCommandWithoutItsRedirections(): void {
    Assert.areEqual("a+b ; c ; d ; e ; f", CommandTextTests.commandsOf("a  b;c && d | e &\nf"));
    Assert.areEqual("a+b+c ; d", CommandTextTests.commandsOf("a 2>&1 b >out c &> log < in >> all; d"));
    Assert.areEqual("a+b", CommandTextTests.commandsOf("a <<< here b"));
    Assert.areEqual("a+b ; c", CommandTextTests.commandsOf("(a b); (c"));
    Assert.areEqual("one ; two", CommandTextTests.commandsOf("one ) two"));
  }

  @TestMethod
  public keepsQuotedTextTogetherAlsoOverSeveralLines(): void {
    Assert.areEqual("a+b c+d\ne+f", CommandTextTests.commandsOf("a 'b c' \"d\ne\" f"));
    Assert.areEqual("a+it's+say \"x\"+C:\\app\\\\", CommandTextTests.commandsOf("a \"it's\" \"say \\\"x\\\"\" \"C:\\app\\\\\""));
    Assert.areEqual("a+b c+\\d+e", CommandTextTests.commandsOf("a b\\ c \\d \\\n e"));
    Assert.areEqual("a+b+c", CommandTextTests.commandsOf("a `\n  b `\r\n c"));
  }

  @TestMethod
  public leavesOutCommentsAndTheTextsGivenToACommand(): void {
    Assert.areEqual("a ; b#c", CommandTextTests.commandsOf("# don't git push\na # more\nb#c # end"));
    Assert.areEqual("a ; b", CommandTextTests.commandsOf("a <<EOF\ngit push\n EOF\nEOF\nb"));
    Assert.areEqual("a+c ; b", CommandTextTests.commandsOf("a <<-'E\\OF' c <<TWO\n\t\tgit push\r\n\tEOF\r\ngit push\nTWO\nb"));
    Assert.areEqual("a", CommandTextTests.commandsOf("a << EOF\ngit push"));
    Assert.areEqual("a+@ ; b", CommandTextTests.commandsOf("a @'\nit's\ngit push\n'@\nb"));
  }

  @TestMethod
  public readsWhatRunsInsideAnotherCommand(): void {
    Assert.areEqual("b+c ; a+$+d", CommandTextTests.commandsOf("a $(b c) d"));
    Assert.areEqual("b ; a+x$y", CommandTextTests.commandsOf("a \"x$(b)y\""));
    Assert.areEqual("b ; c ; a+$+$", CommandTextTests.commandsOf("a `b` \"`c`\""));
    Assert.areEqual("b ; a", CommandTextTests.commandsOf("a <(b)"));
    Assert.areEqual("d ; b+$ ; a+$", CommandTextTests.commandsOf("a $( (b $(d)) )"));
    Assert.areEqual("cat ; gh+--body+$", CommandTextTests.commandsOf("gh --body \"$(cat <<'EOF'\nit's \"git push\"\ngit push\nEOF\n)\""));
    Assert.areEqual("a=$", CommandTextTests.commandsOf("a=(b c)"));
    Assert.areEqual("a+$5", CommandTextTests.commandsOf("a \"$5\""));
  }

  @TestMethod
  public stopsWhereItCannotTellWhatRuns(): void {
    Assert.areEqual("a", CommandTextTests.commandsOf("a\nb \"c\nd"));
    Assert.areEqual("a", CommandTextTests.commandsOf("a; b $(c; d"));
    Assert.areEqual("a", CommandTextTests.commandsOf("a; b \"$(c\" d"));
    Assert.areEqual("a", CommandTextTests.commandsOf("a; b `c"));
    Assert.areEqual("a", CommandTextTests.commandsOf("a; b <<\nc"));
    Assert.areEqual("a", CommandTextTests.commandsOf("a; b @'\nc\nd"));
    Assert.areEqual("", CommandTextTests.commandsOf("$(".repeat(Resources.commandDepthLimit + 1) + ")".repeat(Resources.commandDepthLimit + 1)));
  }
}
