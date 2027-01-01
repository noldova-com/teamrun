/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { MentionResolver, MentionToken, TeammateMention } from "@noldova/teamrun.protocol";

import { CharactersRead } from "../fixtures/characters-read.fixture.js";
import { MatchedNameCase } from "../fixtures/matched-name-case.fixture.js";
import { QuotedNameCase } from "../fixtures/quoted-name-case.fixture.js";
import { RewrittenTextCase } from "../fixtures/rewritten-text-case.fixture.js";

@TestClass
export class MentionResolverTests {
  @TestMethod
  public resolvesUniqueNamesInTextOrderUsingTheirDurableIdentity(): void {
    const alice = new TeammateMention("a", "Alice");
    const team = new TeammateMention("b", "Équipe");
    const available = [alice, team];
    const result = MentionResolver.resolve("@équipe, @ALICE! @Alice @unknown @Équipe".normalize("NFD"), available);
    Assert.areEqual("b,a", result.map(t => t.teammateId).join(","));
    Assert.areEqual(team, result[0]);
    Assert.areEqual(alice, result[1]);
  }

  @TestMethod
  public ignoresCodeEscapesAddressesAndUnknownNames(): void {
    const available = [new TeammateMention("a", "Alice")];
    for (const text of ["`@Alice`", "```ts\n@Alice\n```", "~~~\n@Alice\n~~~", "\\@Alice", "a@Alice", "https://site/@Alice", "@@Alice",
      "@Alice_suffix", "`unclosed @Alice", "``@Alice```still @Alice``"])
      Assert.areEqual(0, MentionResolver.resolve(text, available).length, text);
    for (const text of ["`code` @Alice", "~~~code~~~ @Alice", "~~text~~ @Alice", "(@Alice)", "\\\\@Alice", "``code```more`` @Alice", "````code```` @Alice"])
      Assert.areEqual(1, MentionResolver.resolve(text, available).length, text);
  }

  @TestMethod
  public namesNoOneInAQuotedLineAndKeepsTheNamesAroundIt(): void {
    const available = [new TeammateMention("a", "Alice"), new TeammateMention("b", "Bob")];
    const cases = [
      ...["> @Alice", ">@Alice", "   > ask @Alice", "> > @Alice", "> [@Alice](mention:a)", "> one\n> @Alice\n>\n> @Bob", "> one\r\n> @Alice\r\n",
        "> ```\n> @Alice\n> ```", "Hi\n> @Alice", "Is ` right?\n> Use the ` key, @Alice said", "Is `` right?\nReally?\n> Use the `` key, @Alice said",
        "Is ``` right?\n> Use the ``` key, @Alice said", "~~~\n> Use the ~~~ key, @Alice said\n> and @Bob",
        "`@Bob\n@Bob` said", "```\n> code\n@Bob\n```"].map(t => new QuotedNameCase(t, String.empty)),
      ...["> @Alice\n\n@Bob look", "> @Alice\n@Bob", "@Bob\n> @Alice", "> a lone ` here\n@Bob", "> ```\n> code\n@Bob", "so 2 > 1, @Bob", "\\> @Bob",
        "Is ` right?\n> Use the ` key, @Alice said\n\n@Bob look", "Is ``` right?\n> Use the ``` key, @Alice said\n\n@Bob look",
        "Is ` right?\n> @Alice said so\n\n@Bob look"].map(t => new QuotedNameCase(t, "b"))
    ];
    for (const { text, teammateIds } of cases) {
      Assert.areEqual(teammateIds, MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
      Assert.areEqual(teammateIds, MentionResolver.resolveTeammateText(text, available).map(t => t.teammateId).join(","), text);
    }
  }

  @TestMethod
  public findsNoTeammateInATextWithoutAMark(): void {
    const available = [new TeammateMention("a", "Alice")];
    for (const text of [String.empty, "Alice, look at this.", "[Alice](mention:a)"]) {
      Assert.areEqual(0, MentionResolver.resolve(text, available).length, text);
      Assert.areEqual(0, MentionResolver.resolveTeammateText(text, available).length, text);
    }
  }

  @TestMethod
  public tellsWhetherTheLineAtAPositionIsQuoted(): void {
    const text = "\n> one\n   > two\n    > code\nso 2 > 1";
    const quoted = [...text].map((_, index) => MentionResolver.isQuoted(text, index) ? "q" : "-").join(String.empty);
    Assert.areEqual(`-${"q".repeat(6)}${"q".repeat(9)}${"-".repeat(19)}`, quoted);
    Assert.isTrue(MentionResolver.isQuoted("> one", 5));
    Assert.isFalse(MentionResolver.isQuoted("> one\n", 6));
  }

  @TestMethod
  public readsANameInQuotesInATeammatesTextAsTextAndKeepsTheMessageRulesElsewhere(): void {
    const available = [new TeammateMention("a", "Alice"), new TeammateMention("b", "Bob")];
    for (const text of ["\"@Alice\"", "'@Alice hi'", "“@Alice”", "‘@Alice’", "„@Alice“", "„@Alice”",
      "«@Alice»", "‹@Alice›", "「@Alice」", "『@Alice』",
      "her \"@Alice hi\" chat", "(\"@Alice\")", "'@Alice's chat'", "‘@Alice hasn’t’", "\"@Alice\"5\""]) {
      Assert.areEqual(0, MentionResolver.resolveTeammateText(text, available).length, text);
      Assert.areEqual("a", MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
    }
    for (const text of ["`@Alice`", "```\n@Alice\n```", "\\@Alice", "a@Alice"])
      Assert.areEqual(0, MentionResolver.resolveTeammateText(text, available).length, text);
    for (const text of ["@Alice", "\"hi\" @Alice", "don't @Alice", "Bob's @Alice", "the teammates' @Alice", "5\" @Alice", "\"unclosed @Alice",
      "\"a line\n@Alice\"", "\\\"@Alice\"", "«@Alice", "\"@Bob\" and @Alice", "In the '90s @Alice didn't reply", "'cause @Alice can't",
      "'em @Alice, Bob's", "‘tis @Alice hasn’t", "\"5\"x @Alice"])
      Assert.areEqual("a", MentionResolver.resolveTeammateText(text, available).map(t => t.teammateId).join(","), text);
    Assert.areEqual("b,a", MentionResolver.resolveTeammateText("@Bob \"@Alice\" `@Bob` @Alice", available).map(t => t.teammateId).join(","));
  }

  @TestMethod
  public addressesOnlyTheMentionsThatStartTheTextOrALineAndTheOnesJoinedToThem(): void {
    const available = [new TeammateMention("a", "Alice"), new TeammateMention("b", "Bob")];
    const cases = [
      new QuotedNameCase("@Alice please", "a"), new QuotedNameCase("   @Alice please", "a"), new QuotedNameCase("Done.\n@Alice please", "a"),
      new QuotedNameCase("Done.\r\n @Alice please", "a"), new QuotedNameCase("- @Alice:", "a"), new QuotedNameCase("* @Alice", "a"),
      new QuotedNameCase("+ @Alice", "a"), new QuotedNameCase("1. @Alice", "a"), new QuotedNameCase("2)\t@Alice", "a"),
      new QuotedNameCase("**@Alice**, please", "a"), new QuotedNameCase("- *@Alice*", "a"), new QuotedNameCase("@Alice, @Bob: please", "a,b"),
      new QuotedNameCase("@Alice @Bob please", "a,b"), new QuotedNameCase("@Alice,@Bob", "a,b"), new QuotedNameCase("[@Al](mention:a) please", "a"),
      new QuotedNameCase("@Alice and @Bob,", "a,b"), new QuotedNameCase("@Alice, and @Bob", "a,b"), new QuotedNameCase("**@Alice**, **@Bob**", "a,b"),
      new QuotedNameCase("- @Alice AND @Bob", "a,b"), new QuotedNameCase("@Alice please ask @Bob", "a"), new QuotedNameCase("@Alice, then @Bob", "a"),
      new QuotedNameCase("@Bob\n@Alice, @Bob", "b,a"), new QuotedNameCase("@Alice \"x\" @Bob", "a"), new QuotedNameCase("@Alice\n, @Bob", "a"),
      new QuotedNameCase("ask @Alice", String.empty), new QuotedNameCase("Done. @Alice please", String.empty),
      new QuotedNameCase("I sent its teammate, @Alice, a message.", String.empty), new QuotedNameCase("(@Alice)", String.empty),
      new QuotedNameCase("-@Alice", String.empty), new QuotedNameCase("1.@Alice", String.empty), new QuotedNameCase("- - @Alice", String.empty),
      new QuotedNameCase("**Note:** @Alice", String.empty), new QuotedNameCase("    @Alice", String.empty), new QuotedNameCase("\t@Alice", String.empty),
      new QuotedNameCase("    - @Alice", String.empty), new QuotedNameCase("> @Alice", String.empty), new QuotedNameCase("\"@Alice\" hi", String.empty),
      new QuotedNameCase("\"@Alice\" @Bob", String.empty), new QuotedNameCase("`@Alice` @Bob", String.empty),
      new QuotedNameCase("```\n@Alice\n```", String.empty), new QuotedNameCase("\\@Alice", String.empty)
    ];
    for (const { text, teammateIds } of cases)
      Assert.areEqual(teammateIds, MentionResolver.resolveAddressed(text, available).map(t => t.teammateId).join(","), text);
  }

  @TestMethod
  public endsACodeBlockOnlyAtALineOfItsOwnMarker(): void {
    const available = [new TeammateMention("a", "Alice"), new TeammateMention("b", "Bob")];
    const cases = [
      new QuotedNameCase("```text\nUse ``` to start a code block.\n@Bob, this is an example.\n```\n@Alice, please check it.", "a"),
      new QuotedNameCase("~~~text\nUse ~~~ to start a code block.\n@Bob, this is an example.\n~~~\n@Alice, please check it.", "a"),
      new QuotedNameCase("````\n```\n@Bob\n```\n@Bob\n````\n@Alice", "a"),
      new QuotedNameCase("```\n@Bob\n``` not yet\n@Bob\n`````  \r\n@Alice", "a"),
      new QuotedNameCase("```\n@Bob\n~~~\n@Bob\n```\n@Alice", "a"),
      new QuotedNameCase("~~~ a `b`\n@Bob\n```\n@Bob\n~~~\n@Alice", "a"),
      new QuotedNameCase("```\n@Bob\n   ```\n@Alice", "a"),
      new QuotedNameCase("```\n@Bob\n    ```\n@Bob\n```\n@Alice", "a"),
      new QuotedNameCase("- ```\n  @Bob\n  Use ``` here\n  @Bob\n  ```\n- @Alice", "a"),
      new QuotedNameCase("1. - ```\n     @Bob\n     ```\n@Alice", "a"),
      new QuotedNameCase("```\n@Bob\n\t```\n@Bob\n```\n@Alice", "a"),
      new QuotedNameCase("\t```\n@Bob\n \t```\n@Alice", "a"),
      new QuotedNameCase("  ```\n@Bob\n \t```\n@Alice", "a"),
      new QuotedNameCase("Start it with ``` and a language:\n```text\n@Bob, this is an example.\n```\n@Alice, please check it.", "a"),
      new QuotedNameCase("Start it with ` and a language:\n```text\n@Bob, this is an example.\n```\n@Alice, please check it.", "a"),
      new QuotedNameCase("Start it with ~~~ here:\n\n- ~~~\n  @Bob\n  ~~~\n@Alice", "a"),
      new QuotedNameCase("Use ``one\n```two``` @Bob`` here\n@Alice", "a"),
      new QuotedNameCase("Is ``` right?\n> a quote\n@Alice", "a"),
      new QuotedNameCase("```\n@Bob\n```", String.empty),
      new QuotedNameCase("```\n@Bob\n``` text\n@Alice", String.empty),
      new QuotedNameCase("```", String.empty),
      new QuotedNameCase("```code``` it is\n@Alice", "a"),
      new QuotedNameCase("~~~code~~~ it is\n@Alice", "a"),
      new QuotedNameCase("Use ```code``` here\n@Alice", "a")
    ];
    for (const { text, teammateIds } of cases) {
      Assert.areEqual(teammateIds, MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
      Assert.areEqual(teammateIds, MentionResolver.resolveAddressed(text, available).map(t => t.teammateId).join(","), text);
    }
  }

  @TestMethod
  public readsANameInsideUnderlinedEmphasisAsItReadsOneInsideStars(): void {
    const available = [new TeammateMention("a", "Alice"), new TeammateMention("b", "Bob"), new TeammateMention("r", "Code Reviewer"),
      new TeammateMention("g", "Chat GPT")];
    const cases = [
      ...["_@Bob_ please check", "__@Bob__, please check", "___@Bob___", "- _@Bob_ please check", "- __@Bob__", "_@Bob please check_",
        "**_@Bob_**, please", "_**@Bob**_"].map(t => new QuotedNameCase(t, "b")),
      ...["@Alice and __@Bob__, please check", "_@Alice_ and @Bob", "_@Alice and @Bob_", "__@Alice__, __@Bob__", "**@Alice**, __@Bob__",
        "_@Alice_ @Bob"].map(t => new QuotedNameCase(t, "a,b")),
      ...["__@Code Reviewer__ please", "_@code   reviewer_"].map(t => new QuotedNameCase(t, "r")),
      new QuotedNameCase("_@Chat_, look", "g")
    ];
    for (const { text, teammateIds } of cases) {
      Assert.areEqual(teammateIds, MentionResolver.resolveAddressed(text, available).map(t => t.teammateId).join(","), text);
      Assert.areEqual(teammateIds, MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
    }
    Assert.areEqual("@Bob,@Code Reviewer", MentionResolver.find("see __@Bob__ (_@Code Reviewer_)", available)
      .map(t => "see __@Bob__ (_@Code Reviewer_)".slice(t.start, t.end)).join(","));
  }

  @TestMethod
  public keepsAnUnderscoreThatBelongsToANameOrClosesNoEmphasis(): void {
    const available = [new TeammateMention("a", "Alice"), new TeammateMention("u", "Bob_"), new TeammateMention("s", "snake_case")];
    for (const text of ["@Alice_", "_@Alice__", "_@Alice_suffix_", "a_@Alice_", "a__@Alice__", "_done_ @Alice_", "_ @Alice_", "snake_case @Alice_",
      "_one\n@Alice_", "_@nobody_ @Alice_", "a_ @Alice_"])
      Assert.areEqual(0, MentionResolver.resolve(text, available).length, text);
    const cases = [new QuotedNameCase("@Bob_", "u"), new QuotedNameCase("_@Bob_", "u"), new QuotedNameCase("_@Bob__", "u"),
      new QuotedNameCase("_@snake_case_", "s"), new QuotedNameCase("@snake_case", "s"), new QuotedNameCase("_a_ _@Alice_", "a"),
      new QuotedNameCase("_a _ @Alice_", "a")];
    for (const { text, teammateIds } of cases)
      Assert.areEqual(teammateIds, MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
  }

  @TestMethod
  public findsEachAddressingMentionWithItsOffsetsAndKeepsARepeatedOne(): void {
    const available = [new TeammateMention("a", "Alice"), new TeammateMention("b", "Bob")];

    Assert.areEqual("a:0-6,a:21-27,b:32-36", MentionResolver.findAddressed("@Alice look\nask @Bob\n@Alice and @Bob", available)
      .map(t => `${t.mention.teammateId}:${t.start}-${t.end}`).join(","));
  }

  @TestMethod
  public matchesTheLongestNameAtEachMarker(): void {
    const code = new TeammateMention("c", "Code");
    const reviewer = new TeammateMention("r", "Code Reviewer");
    const lead = new TeammateMention("l", "Code Reviewer Lead");
    const available = [code, reviewer, lead];
    const cases = [
      new MatchedNameCase("@Code Reviewer please", "r", "@Code Reviewer"),
      new MatchedNameCase("ask @code   reviewer", "r", "@code   reviewer"),
      new MatchedNameCase("@Code Reviewer, then", "r", "@Code Reviewer"),
      new MatchedNameCase("@Code Reviewer.", "r", "@Code Reviewer"),
      new MatchedNameCase("@Code Reviewers", "c", "@Code"),
      new MatchedNameCase("@Code Review", "c", "@Code"),
      new MatchedNameCase("@Code Reviewer Lead", "l", "@Code Reviewer Lead"),
      new MatchedNameCase("@Code Reviewer Leads", "r", "@Code Reviewer"),
      new MatchedNameCase("@Code", "c", "@Code"),
      new MatchedNameCase("@Code\nReviewer", "c", "@Code")
    ];
    for (const { text, teammateId, mentioned } of cases) {
      const spans = MentionResolver.find(text, available);
      Assert.areEqual(1, spans.length, text);
      Assert.areEqual(teammateId, spans[0]!.mention.teammateId, text);
      Assert.areEqual(mentioned, text.slice(spans[0]!.start, spans[0]!.end), text);
    }
    Assert.areEqual("c,r", MentionResolver.resolve("@Code and @Code Reviewer and @Code", available).map(t => t.teammateId).join(","));
    Assert.areEqual(0, MentionResolver.resolve("@Reviewer `@Code Reviewer`", available).length);
  }

  @TestMethod
  public matchesANameOfOneHundredCharacters(): void {
    const name = `${"a".repeat(49)} ${"b".repeat(50)}`;
    const long = new TeammateMention("x", name);
    Assert.areEqual("x", MentionResolver.resolve(`hi @${name}!`, [long]).map(t => t.teammateId).join(","));
    const partial = `hi @${name}b`;
    Assert.areEqual(`@${"a".repeat(49)}`, MentionResolver.find(partial, [long]).map(t => partial.slice(t.start, t.end)).join(","));
    Assert.areEqual(0, MentionResolver.resolve(`hi @${"a".repeat(48)}`, [long]).length);
  }

  @TestMethod
  public resolvesATokenByItsIdWhateverItsLabelSays(): void {
    const chat = new TeammateMention("c", "Chat GPT");
    const alice = new TeammateMention("a", "Alice");
    const text = `${MentionToken.format("a", "Al")} asks ${MentionToken.format("c", "Chat")} and ${MentionToken.format("gone", "Alice")}`;

    const spans = MentionResolver.find(text, [chat, alice]);
    Assert.areEqual("a,c", spans.map(t => t.mention.teammateId).join(","));
    Assert.areEqual(MentionToken.format("c", "Chat"), text.slice(spans[1]!.start, spans[1]!.end));
    Assert.areEqual(0, MentionResolver.resolve(`\`${MentionToken.format("c", "Chat")}\``, [chat]).length);
  }

  @TestMethod
  public matchesAFirstWordThatBeginsExactlyOneName(): void {
    const chat = new TeammateMention("c", "Chat GPT");
    const reviewer = new TeammateMention("r", "Code Reviewer");
    const writer = new TeammateMention("w", "Code Writer");
    const code = new TeammateMention("k", "Code");
    Assert.areEqual("c", MentionResolver.resolve("@chat, look", [chat, reviewer, writer]).map(t => t.teammateId).join(","));
    Assert.areEqual(0, MentionResolver.resolve("@Code, look", [chat, reviewer, writer]).length);
    Assert.areEqual("k,r", MentionResolver.resolve("@Code, then @Code Reviewer", [chat, reviewer, writer, code]).map(t => t.teammateId).join(","));
    Assert.areEqual("c", MentionResolver.resolve("@Chat @Chat", [chat, chat]).map(t => t.teammateId).join(","));
  }

  @TestMethod
  public namesNoOneWithAWordThatGoesOnAsAPackageOrAPath(): void {
    const available = [new TeammateMention("g", "Angular Bot"), new TeammateMention("a", "Alice")];
    for (const text of ["@angular/core", "use @angular/core here", "@Angular.json", "@alice/notes", "@Alice.md", "@Alice_x.md"])
      Assert.areEqual(0, MentionResolver.resolve(text, available).length, text);
    const cases = [
      new QuotedNameCase("@angular, look", "g"),
      new QuotedNameCase("@Alice.", "a"),
      new QuotedNameCase("@Alice. Then @angular/core", "a"),
      new QuotedNameCase("@Alice: see @Angular Bot.", "a,g")
    ];
    for (const { text, teammateIds } of cases)
      Assert.areEqual(teammateIds, MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
  }

  @TestMethod
  public reachesTheOneTeammateByTheFirstWordWhenTheNextWordGoesOnAsAPath(): void {
    const available = [new TeammateMention("g", "Angular Bot"), new TeammateMention("a", "Alice")];
    for (const text of ["@Angular Bot/core", "@Angular Bot.json", "@angular, look"])
      Assert.areEqual("g", MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
  }

  @TestMethod
  public endsANameBeforeAnyOfItsWordsThatGoesOnAsAPackageOrAPath(): void {
    const angular = new TeammateMention("n", "Angular");
    const angularBot = new TeammateMention("g", "Angular Bot");
    const review = new TeammateMention("r", "Code Review");
    const reviewTeam = new TeammateMention("t", "Code Review Team");
    const available = [angular, angularBot, review, reviewTeam];
    const cases = [
      new QuotedNameCase("@Angular Bot/core", "n"),
      new QuotedNameCase("@Angular Bot.json", "n"),
      new QuotedNameCase("see @Angular Bot/core here", "n"),
      new QuotedNameCase("@Angular Bot", "g"),
      new QuotedNameCase("@Angular Bot.", "g"),
      new QuotedNameCase("@Angular Bot, look", "g"),
      new QuotedNameCase("@Angular Bot: look", "g"),
      new QuotedNameCase("@Angular Bot!", "g"),
      new QuotedNameCase("(@Angular Bot)", "g"),
      new QuotedNameCase("@Angular. Bot", "n"),
      new QuotedNameCase("@Angular, Bot", "n"),
      new QuotedNameCase("@Code Review Team/notes", "r"),
      new QuotedNameCase("@Code Review Team.md", "r"),
      new QuotedNameCase("@Code Review Team.", "t"),
      new QuotedNameCase("@Code Review Team, then @Code Review.", "t,r"),
      new QuotedNameCase("@Code Review/notes", ""),
      new QuotedNameCase("@Code Review, Team", "r"),
      new QuotedNameCase("@Code Review. Team", "r"),
      new QuotedNameCase("@Angular Bot\nlook", "g"),
      new QuotedNameCase("@Angular\nBot", "n"),
      new QuotedNameCase("@Code Review\r\nTeam", "r"),
      new QuotedNameCase("@Code Review Team\n", "t")
    ];
    for (const { text, teammateIds } of cases)
      Assert.areEqual(teammateIds, MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
  }

  @TestMethod
  public reachesNamesWithMarksWholeInAnyScript(): void {
    const available = [new TeammateMention("h", "राहुल शर्मा"), new TeammateMention("t", "สมศักดิ์ ใจดี"), new TeammateMention("p", "प्रिया"),
      new TeammateMention("f", "\u095E\u0930\u093E\u091C\u093C")];
    const cases = [
      new QuotedNameCase("@राहुल शर्मा, देखो", "h"),
      new QuotedNameCase("@राहुल शर्मा\nदेखो", "h"),
      new QuotedNameCase("@राहुल", "h"),
      new QuotedNameCase("@สมศักดิ์ ใจดี ช่วยดู", "t"),
      new QuotedNameCase("@प्रिया!", "p"),
      new QuotedNameCase("@प्रिया @राहुल शर्मा", "p,h"),
      new QuotedNameCase("@\u092B\u093C\u0930\u093E\u091C\u093C ji", "f"),
      new QuotedNameCase("@प्रियाजी", "")
    ];
    for (const { text, teammateIds } of cases)
      Assert.areEqual(teammateIds, MentionResolver.resolve(text, available).map(t => t.teammateId).join(","), text);
  }

  @TestMethod
  @TestData("a code mark", "`a` ")
  @TestData("three code marks", "x ```a``` ")
  @TestData("code marks that no other closes", "``a` ")
  @TestData("a quote mark that nothing closes", "“a ")
  @TestData("a code mark before a quoted line", "`a\n> b\n")
  @TestData("a code mark before a code block", "`a\n```\nb\n```\n")
  public readsALongTextInOnePassWhateverIsInIt(name: string, part: string): void {
    const once = MentionResolverTests.readsOfText(part, 20_000);
    const twice = MentionResolverTests.readsOfText(part, 40_000);

    Assert.isTrue(once > 0 && twice < once * 3, `${name}: ${once} characters read, and ${twice} in a text twice as long`);
  }

  @TestMethod
  public findsANameBetweenLongRunsOfMarksInOnePass(): void {
    const once = MentionResolverTests.readsOfMarks(10_000);
    const twice = MentionResolverTests.readsOfMarks(20_000);

    Assert.isTrue(once > 0 && twice < once * 3, `${once} characters read, and ${twice} in a text twice as long`);
  }

  @TestMethod
  public endsCodeAtTheMarkOfItsLengthOrBeforeACodeBlock(): void {
    const token = MentionToken.format("a", "Alice");
    const cases = [
      new RewrittenTextCase(`\`\` \` ${token} \`\` ${token}`, `\`\` \` ${token} \`\` @Alice`),
      new RewrittenTextCase(`\` one\ntwo ${token} \` ${token}`, `\` one\ntwo ${token} \` @Alice`),
      new RewrittenTextCase(`\` one\n\`\`\`\n${token}\n\`\`\`\n${token}`, `\` one\n\`\`\`\n${token}\n\`\`\`\n@Alice`),
      new RewrittenTextCase(`\` one\n- 1. ~~~\n${token}\n~~~\n${token}`, `\` one\n- 1. ~~~\n${token}\n~~~\n@Alice`),
      new RewrittenTextCase(`\` one\n\`\`\` two \` ${token}`, `\` one\n\`\`\` two \` @Alice`),
      new RewrittenTextCase(`\\${token} [ ${token}`, `\\${token} [ @Alice`),
      new RewrittenTextCase(`\` one\n`, `\` one\n`)
    ];
    for (const { text, expected } of cases)
      Assert.areEqual(expected, MentionResolver.rewrite(text, t => t.label), text);
  }

  @TestMethod
  public rewritesEachTokenOutsideCodeAsTheNameItIsGiven(): void {
    const token = MentionToken.format("c", "Chat");
    const text = `${token} and \`${token}\`, then ${MentionToken.format("x", "Someone")}.`;
    Assert.areEqual(`@Chat GPT and \`${token}\`, then @Someone.`, MentionResolver.rewrite(text, t => t.teammateId === "c" ? "Chat GPT" : t.label));
    Assert.areEqual("> @Chat GPT", MentionResolver.rewrite(`> ${token}`, () => "Chat GPT"));
    Assert.areEqual("no tokens", MentionResolver.rewrite("no tokens", () => "never"));
  }

  private static readsOfText(part: string, length: number): number {
    const text = part.repeat(Math.ceil(length / part.length)) + MentionToken.format("a", "Alice");
    return CharactersRead.countOf(() => {
      MentionResolver.rewrite(text, t => t.label);
      MentionResolver.resolveTeammateText(text, [new TeammateMention("a", "Alice")]);
    });
  }

  private static readsOfMarks(length: number): number {
    const marks = "_".repeat(length);
    const text = `${marks}@Alice${marks}`;
    return CharactersRead.countOf(() => {
      const [span] = MentionResolver.find(text, [new TeammateMention("a", "Alice")]);
      Assert.areEqual("@Alice", text.slice(span?.start, span?.end));
    });
  }
}
