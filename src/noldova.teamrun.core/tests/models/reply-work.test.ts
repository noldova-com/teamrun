/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ReplyWork } from "@noldova/teamrun.core";
import { ErrorCode, Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

@TestClass
export class ReplyWorkTests {
  @TestMethod
  public ownsTheCapturedReplyAndItsCancellation(): void {
    const message = new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const trigger = new Message("t", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, "role", trigger, 2);
    Assert.areEqual(message, work.message);
    Assert.isNull(work.provider);
    Assert.areEqual("role", work.instructions);
    Assert.areEqual(trigger, work.trigger);
    Assert.areEqual(2, work.hop);
    Assert.isFalse(work.run.isCancelled);
    work.run.cancel();
    Assert.isTrue(work.run.isCancelled);
    work.run.close();
  }

  @TestMethod
  public keepsItsInputsWhenItsReplyIsMarkedAsAwaited(): void {
    const message = new Message("m", "c", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const trigger = new Message("t", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, "role", trigger, 2, null, "first", trigger, 9);
    const marked = work.withAwaited();

    Assert.areEqual("false true m m", [work.message.isAwaited, marked.message.isAwaited, marked.message.id, marked.run.messageId].join(" "));
    Assert.areEqual("role t 2 9", [marked.instructions, marked.trigger.id, marked.hop, marked.turns].join(" "));
    Assert.isNull(marked.provider);
    Assert.isNull(marked.wake);
    work.run.close();
    marked.run.close();
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public keepsWhetherItWasPreparedWithAChoiceForTheChatWhenItIsMarkedOrGoesAgain(isChosenHere: boolean): void {
    const message = new Message("m", "c", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, null, message, 0, null, null, null, 1, isChosenHere);
    const [marked, again] = [work.withAwaited(), work.again()];

    Assert.areEqual([isChosenHere, isChosenHere, isChosenHere].join(), [work.isChosenHere, marked.isChosenHere, again.isChosenHere].join());
    for (const item of [work, marked, again])
      item.run.close();
  }

  @TestMethod
  public keepsTheLongerChainAndTheSendersOfAnUrgentMessageItTookIn(): void {
    const message = new Message("m", "c", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const trigger = new Message("t", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const reader = new ReplyWork(message, null, null, trigger, 2, null, null, null, 9);
    const urgent = new ReplyWork(message, null, null, message, 4, null, null, null, 5);
    urgent.sendFrom(new ReplyWork(trigger, null, null, trigger, 3));

    reader.takeIn(urgent);

    Assert.areEqual("4 9 m t", [reader.hop, reader.turns, reader.takenIn.map(t => t.id).join(), reader.sentBy.map(t => t.id).join()].join(" "));
    Assert.areEqual(0, reader.handOffs.length);
    reader.run.close();
    urgent.run.close();
  }

  @TestMethod
  public holdsTheRunningReplyOnceItsTurnBegins(): void {
    const message = new Message("m", "c", 1, MessageAuthor.Provider, "t", MessageStatus.Pending, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", null, null);
    const trigger = new Message("t", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, null, trigger, 0);

    work.beginTurn("t2");

    Assert.areEqual(`m ${MessageStatus.Running} t2`, `${work.message.id} ${work.message.status} ${work.message.startedAt}`);
    work.run.close();
  }

  @TestMethod
  public joinsHandOffsInOrderAndKeepsTheLongestChainAndTheMostTurns(): void {
    const message = new Message("m", "c", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const trigger = new Message("t", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, null, trigger, 2);
    Assert.areEqual(0, work.handOffs.length);
    work.join(new Message("a", "c", 2, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"), 1);
    Assert.areEqual(2, work.hop);
    work.join(new Message("b", "c", 3, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"), 3);
    Assert.areEqual(3, work.hop);
    Assert.areEqual(4, work.turns);
    work.join(new Message("c", "c", 4, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"), 1, 9);
    Assert.areEqual("3 9", `${work.hop} ${work.turns}`);
    Assert.areEqual("a,b,c", work.handOffs.map(t => t.id).join(","));
    const woken = new ReplyWork(message, null, null, trigger, 1, null, null, null, 7);
    Assert.areEqual("1 7", `${woken.hop} ${woken.turns}`);
    work.run.close();
    woken.run.close();
  }

  @TestMethod
  public standsAtItsMessagesNumberUntilItMovesToAnotherPlace(): void {
    const message = new Message("m", "c", 5, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const trigger = new Message("t", "c", 4, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, null, trigger, 0);
    const before = work.place;
    work.moveToPlace(2);
    work.run.close();

    Assert.areEqual("5,2", `${before},${work.place}`);
  }

  @TestMethod
  public givesItsSendersItsChainAndItsPlaceToTheReplyThatStartsAgain(): void {
    const [reply, asked, handOff, stood, sender] = ["m", "t", "h", "s", "o"].map((id, index) =>
      new Message(id, "c", index, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));
    Assert.isDefined(reply);
    Assert.isDefined(asked);
    Assert.isDefined(handOff);
    Assert.isDefined(stood);
    Assert.isDefined(sender);
    const work = new ReplyWork(reply, null, "role", asked, 2, null, "chain", null, 5);
    work.takeSenders([handOff], [stood], [sender], true);
    work.moveToPlace(7);
    const again = work.again();
    const next = new ReplyWork(asked, null, null, asked, 0);
    next.standIn(again);
    const sent = new ReplyWork(asked, null, null, asked, 0);
    sent.sendFrom(again);
    for (const item of [work, again, next, sent])
      item.run.close();

    Assert.areEqual("h|s|o", [again.handOffs, again.standsFor, again.sentBy].map(t => t.map(u => u.id).join()).join("|"));
    Assert.areEqual("|s,h,m|o", [next.handOffs, next.standsFor, next.sentBy].map(t => t.map(u => u.id).join()).join("|"));
    Assert.areEqual("chain,2,5,7,Pending", [again.chain, again.hop, again.turns, again.place, again.message.status].join());
    Assert.areEqual("false,true", [work, again].map(t => t.keepsPlace).join());
    Assert.areEqual("true,true,true", [again, next, sent].map(t => t.hasUnknownSender).join());
  }

  @TestMethod
  public continuesWorkOnceItReadAnUrgentMessageOrGoesOnFromAnEarlierReply(): void {
    const message = new Message("m", "c", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, null, message, 0);
    const urgent = new ReplyWork(message, null, null, message, 0);
    const before = work.continuesWork;
    work.takeIn(urgent);
    const goesOn = new ReplyWork(message, null, null, message, 0, null, null, message);
    for (const item of [work, urgent, goesOn])
      item.run.close();

    Assert.areEqual("false,true,true", [before, work.continuesWork, goesOn.continuesWork].join());
  }

  @TestMethod
  public refusesToReadTheProvenanceOfAReplyWhoseMessageHoldsNone(): void {
    const message = new Message("m", "c", 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const trigger = new Message("t", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t");
    const work = new ReplyWork(message, null, null, trigger, 0);

    const failure = Assert.throws(() => work.provenance, ServiceException);

    Assert.areEqual(JSON.stringify([ErrorCode.Internal, "m"]), JSON.stringify([failure.info.name, failure.info.arguments[0]]));
    work.run.close();
  }
}
