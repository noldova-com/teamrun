# Write to your teammates

Everything you ask happens in the message box at the bottom of a chat.
This page covers who answers, how you choose their model and effort, how you call several teammates at once, and what happens when you write while they're still working.

![An @mention being typed in the message box, with the teammates offered: the chat's members first, then other teammates](/screenshots/messages-composer.png)

## Send a message

Type in the box and press Enter.
Shift+Enter starts a new line.
If you'd rather send with Ctrl+Enter (Cmd+Enter on macOS), change **Send a message with** in [Settings](settings.md#composer).

What you type stays in the box as a draft, per chat, also across a restart.
You can type as soon as a chat opens: if its draft is still loading, the draft goes above what you typed, after an empty line.
You can send once it's there.

When you close the window, unsent text is saved first, also the changed words of a waiting message you're editing.
If that takes more than about 2 seconds, or a save fails because the disk is full, for example, TeamRun says so and lets you choose.
**Quit now**, or **Close now** for a window, goes on without waiting, and **Cancel** keeps everything open and running.
An unsent message that couldn't be saved is kept on your computer meanwhile, and is back in its chat's box at the next start.
Its attached files aren't kept, so add them again.
If the message can't be kept either, TeamRun says that it will be lost: copy it first if you need it.

If the window itself has stopped responding, its text can't be kept: TeamRun waits 5 seconds and then asks whether to close it.
**Keep open** keeps the window and your text, and **Close anyway** closes without that text.

## Quote a part of a chat

Select text in a message and choose **Quote** beside it.
The text goes into the message box as a quote, with its formatting, and you write your answer under it.
Quote as often as you like before you send.

![Reviewer's answer selected in a chat, with the Quote button beside it](/screenshots/messages-quote.png)

Right-click selected text for more:

- **Copy** copies the text, and **Copy as Markdown** copies it with its formatting, such as headings, lists and code.
- **Quote** puts it into the message box, also from another panel, such as the output of a command.
- **Quote in a new chat** starts a chat in the same project with the quote in its message box.
- **Search the web** searches for the text in TeamRun's browser, with the search engine from the browser's settings.
  Nothing is sent before you choose it.
  It needs the Browser module and shows for up to 500 characters.

On a link to a file in the selected text, the menu also has the file's own rows: **Open**, and the one that shows the file in its folder.

![The menu of the selected answer: Copy, Copy as Markdown, Quote, Quote in a new chat and Search the web](/screenshots/messages-quote-menu.png)

## Who answers

- **Mention a teammate:** type `@` and the start of its name, and pick it from the list.
  Every teammate you mention answers, one after another.
  A full name, or a first word that starts only one teammate's name, is enough.
- **Mention no one:** the teammate shown in the picker answers.
  After a message that mentions a teammate, that teammate stays the one who answers next, also when you come back to the chat later.
- **Someone else:** choose **Choose who answers** at the end of the picker's menu, then a teammate, or **New teammate…**.
- **No one chosen:** when you take out the teammate who answers, the picker says **Choose who answers**.
  Your message waits in the box until you choose one there or mention a teammate.

A new chat starts with the teammate you used last.
While you have no teammate yet, **Your first teammate** above the box helps you make one.

A chat from an earlier version, where a provider answered without a teammate, goes on with the teammate you mentioned last there, or else the one you used last.
It keeps the provider, model, effort and session it had, and the earlier replies keep the names they show.
If the permission button there says **Choose permissions**, choose them once; you can send after that.

A name inside code doesn't count as a mention, and neither does something like `@angular/core`.
A name in a quote, a line that begins with `>`, asks no one either; mention the teammate under the quote if you want its answer.

A teammate you mention joins the chat.
The members bar at the top of the chat shows who's in; see [Teammates in a chat](teammates.md#teammates-in-a-chat).

## Choose the model, effort and speed

The picker beside the box reads like `@Codex · GPT-5.5 · High`: who answers, the model and the effort.
Its tooltip also names the provider and the account the next reply uses.
Choose it to change them:

- **Model:** the models the provider lists for you.
  **Refresh models** asks the provider again, for example after you changed your plan.
- **Effort:** the provider's own levels; its default carries **Recommended**.
  With none chosen, the provider's own default applies.
- **Speed:** only for a model with speeds, such as Standard and Fast.
- **Provider:** any provider you're signed in to.

The picker follows what you write: once you mention a teammate, it shows that teammate, and when you take the mention out, it shows the one before.
With two or more teammates mentioned, it names them all, such as `@Bob, @Carol`, and its menu lists them, so you can open each one's model on its own.
The permissions button's menu lists them too, for each one's permissions.
The button shows the permissions they share, or **Mixed permissions**, and warns while any of them can act without asking.

What you choose applies to that teammate in this chat only.
A model that doesn't offer the teammate's own effort or speed uses its own default.
If the teammate follows the provider's default, you can choose that default in the list.
If the teammate has its own model, choose that model again to follow the teammate, including later changes in **Edit teammate**.

You can also let the teammate use another provider in this chat, for example one with usage left.
Its other chats stay on its own provider.
The teammate starts a new session there and first gets a handover of the chat.
Back on a provider it used in this chat before, it goes on in its session there and is told what was said since.
If that is too much, it starts a new session with a handover.
**Use @Reviewer's own settings**, with the teammate's name, goes back to its own provider, model and effort; it's there only while this chat differs from them.
You can't change the provider while the teammate's reply runs.
The teammate's permissions come along at the same level, never with more freedom.
If the other provider has no mode that strict, TeamRun tells you, and you can choose permissions that allow more first.
The same counts when you remove a provider that a chat still uses, and when you make the other provider the teammate's default.

![The three models available to Reviewer, with GPT-5.5-Mini checked](/screenshots/messages-teammate-model.png)

**Make it @Codex's default** saves it to the teammate, the provider too, and **Edit @Codex…** opens its dialog.

Your message only ever goes to the teammate you chose.
When that teammate can't answer, because its provider is signed out, turned off or deleted and no other one in its [Sustain list](sustain.md) can, the message box keeps your message, says why and offers **Providers**.
Fix the provider there, or let another teammate answer, and send it again.

TeamRun keeps no model list of its own: what each menu offers is what your provider offers you.
Next to the picker, a gauge such as `Context 64%` shows how full the teammate's session is, and its tooltip says when it compacts.

### Context window

In a teammate's dialog, **Context window** chooses when a long chat is summarized, on providers that let you choose:

- **Claude Code:** 200K, 400K or 1M, or any size from 100K.
  Once a reply has reported the model's window, that is the largest size; before that TeamRun sets no limit, and Claude Code lowers a size above what it takes.
- **Codex:** 128K, 256K or 500K, the model's own window once a reply has reported it, or any size from 64K.
  Codex names no limit to TeamRun, so Codex decides: it lowers a size above the model's maximum when it knows that maximum.
  Otherwise it keeps the size, and a reply can fail once the chat grows past what the model takes.
- **Local models:** for a model file, any size from 2.048K up to what the model takes.
  A model on a server runs with the size the server set; when it names none, any size from 2.048K.
- **Default** uses the model's own window.

When the provider doesn't name a limit, TeamRun takes any size you type from the provider's minimum, and the hint under the size says so.

![A custom context window, with a hint that names only the smallest size](/screenshots/messages-context-window.png)

With other providers, such as GitHub Copilot, Grok and ACP agents, you can't choose a window in TeamRun.
Their teammates' dialogs show **Context window** turned off, with the reason under it.
If the provider refuses the size when the teammate replies, the reply shows the provider's own error.

For Claude Code, a window you choose here takes precedence over `CLAUDE_CODE_AUTO_COMPACT_WINDOW` in your Claude Code settings.
If the reply still gets a smaller window, a note at the end of the reply tells you what limited it.

## Write to several teammates

Mention them all in one message, such as:

> @Builder fix the failing test. @Reviewer review the change once Builder is done.

Each one you mention answers, in turn, in the same chat.

To message a whole team at once, with each teammate answering in its own chat, use [the Organization view](organization-messages.md).

### Hand-offs

A teammate can pass work to another teammate by addressing it at the start of its reply, or at the start of a line, such as `@Reviewer, please check this.` or `@Bob, @Carol: please check`.
A name in the middle of a sentence, in quotation marks or in code hands nothing off.
The teammate handed to answers in the same chat.
In a teammate's [Organization chat](organization-messages.md#organization-chats) only that teammate answers, so there such a line starts no one.

A chain of hand-offs stops at the **Teammate hand-offs** limit in [Settings](settings.md#replies), 4 by default; your own messages are never limited.
At the limit, the chat says the chain stopped; mention a teammate to go on.
If you stop a reply that was about to hand off, it hands off to no one and says so, such as "Stopped before handing off to Bob."
When the teammate can't answer because its provider is turned off, signed out or deleted, the reply says so, such as "Bob didn't start: its provider is turned off."
It also says so when that teammate waits for you to choose its permissions in an old chat.
TeamRun tells the teammate that handed the work over the same, once, in a new turn, so it can go on without that answer or ask someone else.
The chat shows that as a line, such as "Alice got no answer from Bob".

### Messages to other chats

A teammate can also send a message to another chat, where the teammate there answers, and the answer comes back the same way.
To have someone else answer there, the message addresses them as a hand-off does, at its start or at the start of a line, such as `@Alice and @Bob, please check this.`
In a teammate's Organization chat, only that teammate answers.
A name in the middle of a sentence only mentions that teammate: it starts no one and adds no one to the chat.
In a reply, a line that starts with `@Name` works only inside that chat and never reaches the teammate's own chat.
To get an answer from a teammate in another chat, a teammate sends a message to that chat.
When a teammate answers a message from another chat only with such a line for its sender, TeamRun starts it once more and says that the line reached no one, so it can send a message instead.
The same goes for a later turn that the teammate's own work started, such as a command, a sub-agent or a reminder.
The chat shows it as a line, such as "Told Bob that its message didn't reach Alice".
When no turn could start, such as at the limit on turns, the line is "A message from Bob didn't reach Alice", with the reason under it.
There is no such line when the answer goes back by itself, because the sender waits for it, or when the teammate also sent a message.
A message waits for the teammate's running reply to end.
To stop or correct work that runs now, a teammate can mark its message as urgent; see [Urgent messages](#urgent-messages).
When an answer comes back, the asking chat folds it into one small muted line with no avatar, such as **1 message from Bob · 12:09 PM ›**.
Click **›** or press Enter on it to open a list with a row for each message, such as **From Bob** and the reply's first words, and again to fold it.
The first row of an open line shows its time.
Each row after it shows the time only when the minute changes.
A short reply shows whole in its row; choose a longer one's **›** to read all of it, and again to fold it.
A reply that failed or was stopped says so in its row, with the reason, such as **Bob · Failed: Out of disk**, also when the reply wrote nothing.
Several replies that one stop ended share one row, such as **Bob · 3 replies stopped by you**, or the name of the teammate that stopped them.
Open such a row to read the messages the replies were for; one the teammate never read ends in **(not read)**.
The asking teammate hears of such a reply at once, whether or not it asked to be woken, while the other replies to its message go on.

![An opened line of messages from Alice and Bob: Alice · Failed: Out of disk, and Bob · 3 replies stopped by you, opened to the three messages they were for, two of them not read](/screenshots/messages-reply-unfinished.png)

Select a chat named in the opened reply to go there.
A chat's name in any of these lines, and a link to a chat in a text, opens that chat in a [preview tab](window.md#chats-and-projects).
Double-click it to keep that chat's tab open, or press Ctrl+Enter on it, or Cmd+Enter on macOS.
If the work never came back, its row says why.
When the reply there leaves a sub-agent or background task running, the answer comes back only once that work ends, and once the reply the teammate there gives for it ends too, so it brings that reply's text, not the first one's.

![Bob's reply from Operations folded into its line, 1 message from Bob, with its time, under the message that sent him the work and above Builder's answer to it](/screenshots/messages-reply-after-background.png)

When a restart cuts several replies from one chat, the row names that chat once and says how many replies it cut.
When it cuts the work a chat sent to several chats, that chat shows one row, **No reply from** *the number of* **chats**.

A message a teammate sends from another chat folds into the same line, so a long report doesn't fill the chat.
Open the line, then choose the message's **›** to read it, and again to fold it.
The opened text takes the line's muted color and smaller size.
Your own messages and the replies written in this chat don't fold into this line.

![A status report from Bob · Operations folded into its line, 1 message from Bob, with its time and the chevron that opens it](/screenshots/messages-from-other-chat.png)

For a long message, you may see a preview and **Loading the rest…** underneath it.
If loading fails, TeamRun shows how many characters you can read.
Choose **Retry** beside that count to load the rest of that part.
A long file change, a long thought, a long message a teammate sent and the text of what woke a teammate show the same line.

![An opened message from another chat showing the first 4,096 of 300,000 characters and the Retry button](/screenshots/messages-retry.png)

A message a teammate sends to its own chat shows like the chat's other messages.
In the sending teammate's reply, the message it sent is a step that says who got it and its first words, such as **To Bob · Please check it**, and opens to the whole message when the row can't show all of it.
Several messages sent in a row share one row, such as **Sent 2 messages to Bob, Ana**, that opens to each of them.
A send that hasn't finished shows as **Sending a message to Bob**, and one that was denied or failed shows **Couldn't send a message**, with the reason inside.
A finished reply also shows **Couldn't send a message to Bob** above its text, unless a later step in the same reply sent a message to the same chat or report.
When the failed step named no chat or teammate, a later message has to reach the teammates its text was addressed to, by the same tool and in the same organization.
A failed report whose organization isn't known keeps its error, since no later report can be shown to reach the same place.
The failed step stays in the steps either way.

![A finished reply with its steps open: a send to Theo that failed, then a send that reached Theo, and no error above the reply's text](/screenshots/messages-send-fixed.png)
The step names up to three teammates and counts the others.

Once the answer reaches the asking chat, TeamRun folds the final text into a **Reply to** line at the end of the reply in the other chat.
For an organization chat, you might see **Reply to Bob · Operations ›**.
For another chat, you might see **Reply to Alice in First ›**.
Choose **›** to read the answer here, or select **Operations** or **First** to go to the chat that asked.
If the answer never reaches that chat, the text stays in full where it was written.

![A sent message's row with Bob's name and its first words, and Reply to Bob · Operations, each folded to a line under Builder's text](/screenshots/messages-reply-to.png)

A step that uses one of TeamRun's own tools, or the Terminal's, the Browser's, Git's or computer use's, says in words what it does, such as **Listing the chats** while it runs and **Listed the chats** after it.

![A working reply's steps: Listed the teammates, Read a chat's messages, Checked the Git status, Read the changes, Started a sub-agent, Committed changes and Sending a message to Bob and Ana](/screenshots/messages-steps.png)

**Settings › TeamRun › Messages from other chats** decides whether **Reply to** lines, and the lines that messages from other chats fold into, start folded or open.
**Open** shows a line's rows, while a long message in it still opens with its own **›**.
Click **›** or press Enter on one to open or fold it.
It stays that way while the chat is open.

Messages to other chats count toward **Teammate hand-offs** too.

### Urgent messages

An urgent message goes into the reply that runs there, as one you steer does, so the teammate reads it before it goes on.
It's only for stopping or correcting work that runs; new work and answers go as ordinary messages.
It then shows inside that reply as one small line, where the teammate read it, such as **1 message from Bob · Urgent · 12:09 PM ›**.
Click **›** to read all of it, and again to fold it.

![The line "1 message from Bob · Urgent" inside Builder's running reply, between what Builder wrote before and after reading the message](/screenshots/messages-urgent.png)

With **Show only a reply's last text** on, the message is behind the reply's arrow, and the reply's name row counts it with the other messages from teammates.
Open the arrow to see it as a row, such as **From Bob · Urgent**.
**Messages from other chats** set to **Open** shows its text right away.

Codex, Claude Code, Grok and Pi can take one in.
On Claude Code, a command or sub-agent that runs then moves to the background, as with a message you steer.
While another tool runs, such as a web search, the message waits until that tool ends.
Your own waiting messages always go first, so an urgent message waits while one of them does.
Urgent messages keep their order too.
When no reply runs, or the reply can't take the message, it waits as the next one after yours, before the other messages from teammates, and its row says **Urgent** too.
The sending teammate is told which of the two happened.
If TeamRun can't tell whether the teammate read an urgent message, it doesn't send it again: the message's reply fails with a note, and the sender hears of it.
Urgent messages count toward the **Teammate hand-offs** limit, so two teammates can't keep each other busy without end.

### Several messages from other chats

Two or more messages from other chats in a row fold into one line with how many messages there are, who sent them and when, such as **3 messages from Bob, Carol, Alice · 12:02–12:03 ›**.
Permission requests and questions of teammates that [wait for you in this chat](organization-messages.md#when-a-teammate-waits-for-you) go into the line once they're answered, counted by their answers, such as **2 requests allowed, 1 denied**.
A request answered while a reply of this chat's teammate was running goes into that reply's top line instead.
Click it to see a row for each message, in order, and again to fold them into one.
While a reply works, clicking the green dot or the words after it does the same.
The times run from the first message to the last, or to when the last reply of the line ended, also while a background task still runs.
While one of its replies works or asks for a permission, the second time is the current minute.
Each row shows a short message whole, and a long one's first words until you click it.
Click its words to fold it again; a link, a file or a button in it does only its own work, and selecting words leaves it open.
One you open or fold yourself stays that way, also after you close the group and open it again.
A message you have open when another one joins it stays open, and the words you read stay where they are.
A reply with something to read ends the group: the message it answers stays in the line, and the reply comes right under it.
A reply to one of these messages stays in its line from its first moment.
While it works, the line says what it does, such as **Running a command…**, or shows the words it writes, with a green dot before them and **Stop** at the end.
Stop stops every reply that works in the line; with more than one, its tooltip names their teammates.
While any reply in the line works or asks for a permission, the line says **working for** and the time since the first one started; its range runs to the current minute.
Only once all of them ended does it say **worked for** with the total time of the replies in the line; a reply that stays on a row of its own, such as one that asked for a permission, keeps its time there.
While background tasks or sub-agents of its replies run and no name of theirs stands over the line, the line says how many at its end, after **Stop**, such as **1 task running**, as a [name row](approving.md#when-a-reply-ends) does.
Under their teammate's name, the name row counts them.
A line under another teammate's name keeps its own count.
The count stays once the reply ended, for as long as the work runs, beside **worked for**.
Select it to open the **Background tasks** or **Sub-agents** panel at that work.

![A line of five messages from Bob and Carol that says working for 1s and Running a command, with Stop at its end](/screenshots/messages-grouped-working.png)

![A line of two messages from Bob and Carol whose reply runs a command, with Stop and then 1 task running at its end](/screenshots/messages-grouped-task.png)

Once the reply has something for you, it gets rows of its own under the line, and stays there.
That is a text that doesn't count as empty, a question or a permission, an error, a page or an image it shows you, a plan, an attachment, a message you send into it, or a message to another chat that wasn't sent, which shows as an error that names whom it was for.
A reply whose texts all count as empty stays in the line.
A text counts as empty when you list it, such as a period, under **Settings › TeamRun › Treat as an empty reply**; the list has nothing in it at first.
One that said something before it ended on such a text stays in the line too, unless **Show only a reply's last text** is on: then it gets rows of its own, which show what it said.
An answer that another chat waits for is for that chat, so its text alone keeps the reply in the line.
A reply that only changed files stays in the line too, wherever the files are, and so does a reply you stopped, or one with only notes.
A reply with none of these stays in the line too, and the line counts what it sent, such as **3 messages from Bob, Carol · 2 sent · 12:02–12:03 ›**.
Open the group to see that reply, with its steps, its texts and the messages it sent, in the order they happened.
The steps between two texts, notes or sent messages share one row, with the time of the first of them and what they did, such as **Ran 2 commands**.
A step alone shows its own title, and a thought alone its first sentence; its **›** is there only when there is more to open, such as a command's output or the rest of the thought.
What the reply does now, a step it runs or a text it writes, is in its last row with a green dot, and the line's heading doesn't repeat it.
Only what has no row, such as **Thinking…** or a retry, stays in the heading.
A background task keeps its own row at the time it started.

![An open line of a message from Bob with Lead's reply to it at work: a step, a text, a row for two commands, another text, and the step that runs now last with a green dot](/screenshots/messages-grouped-order.png)

A reply that a finished background task starts stays in the line in the same way, when the reply that started the task is in it.
A line with a single message works the same: it says what the reply to it does, and opens to the message and that reply's steps.
A step or a state, such as **Running a command…**, takes up to half of the chat's width, while text the reply writes fills the rest of the line up to **Stop**.
In a narrow chat the time is left out first, then the names are shortened and left out, and only then the rest of the line's label is cut, so you can always read what the reply does.
When the line has no room left for a count of running work, what the reply does, **Stop** and the count move to a row of their own under it.
The line counts, names and times only the messages the group hides, and says the same once you open it.
A message with a note under it, such as why a chat wasn't woken, always keeps its own line.

A finished reply in a line is empty when it has no text, or when every text in it is one you listed there.
With **Show only a reply's last text** off, a last text you listed is enough.
It doesn't matter whether it ran steps, thought or sent messages before that.
A reply that failed, was stopped or still works doesn't count.
The opened line shows the messages, the steps and what a teammate thought, and has no row for a reply that was empty.
An empty reply to a message with a note under it shows under that message while you have the message open.
A finished background task of Claude Code that has no line of its own leaves no row when the reply it started says nothing.

A reply to another chat's message or to a background task that ran steps, changed files or sent messages shows, unless a line holds it, but without a last text that counts as empty.
Its result is then the last text before that one.
A reply that failed, was stopped, waits for your approval or has a note shows its text too.
A reply to your own message always keeps its own row, but with **Show only a reply's last text** on, a text you listed doesn't show in it.

![Three messages from Bob, Carol and Alice folded into one line that counts one sent message, Lead's answer about the lake detour under it, and a later message from Bob in its own line](/screenshots/messages-grouped.png)

One teammate's replies in a row stand under one avatar and name, also with a line between them.
Once they ended, the name row's time worked and its buttons speak for the replies above the first such line, and each line's row for [the replies right under it](#a-replys-name-row).
The name shows again after you or another teammate write, on a new day, and once **Group messages within** has passed.
A reply that a message from another chat or a task's end woke stays under the name too, also while its background tasks run.
Running work is different: the name row counts the running tasks of all that teammate's replies under it, also those in and below the lines, such as **2 tasks running**.
Its time doesn't count that work: once the replies ended, it says **Worked for** with the time they took, also while tasks still run.
In a narrow chat the count goes to the next line, under the name.
A line whose reply still works keeps its own **Stop**.
A name row speaks only for its own teammate: a line that holds another teammate's reply stays in view, with that reply's time, count and **Stop**.
Such a line says whose work it is, such as **Lead worked for 40s**, **1 message from Bob · Lead worked for 40s**, **1 message from Bob · Lead** when there was nothing to do, or **Ada and Lead worked for 1m 20s**.
In a narrow chat it leaves out the senders first, then the count of messages, and only then the teammate's name is cut.

![Ada's name row over its answer, a line that says 1 message from Bob and Lead worked for 40s, and Ada's next answer](/screenshots/messages-grouped-other.png)

![Lead's name row that says 2 tasks running, its reply, and under it a line of a message from Bob that says Running a command, with its own Stop and no count](/screenshots/messages-grouped-name.png)

**Messages from other chats** also sets whether groups start folded or open.

## Write while a reply runs

The box stays open while a teammate replies.
A message you send then goes one of three ways:

| Way | What it does | Key |
|---|---|---|
| **Steer** | Goes into the running reply, once the reply can take it. | Enter, by default |
| **Queue** | Waits, and goes as the next turn once the running reply ends. | Alt+Enter |
| **Stop and send** | Stops the running replies and goes first. | Ctrl+Enter, Cmd+Enter on macOS |

Enter does what **While a reply runs, Enter** in [Settings](settings.md#composer) says: **Steer** by default, **Queue** or **Stop and send**.
These keys hold while you send with Enter.
With **Send a message with** set to Ctrl+Enter, Enter's way takes Ctrl+Enter (Cmd+Enter on macOS), and **Stop and send** takes Ctrl+Shift+Enter (Cmd+Shift+Enter); Alt+Enter stays **Queue**.
While a reply runs, the Send button turns into a button that names Enter's way, such as **Steer**, next to **Stop**.
Its arrow opens **Other ways to send**, which lists each way with its key.
**Stop and send**, and **Send now** for a waiting message, end the running replies and what is left of the same work, such as a second teammate's reply to the same message of yours.
Other messages that wait for their turn, such as those from other chats, stay in their order and are answered after yours.
**Stop** stops the reply without sending what you wrote.
When a reply starts by itself just as you choose **Send**, your message waits as **Queue** does.

Codex, Claude Code, Grok and Pi take a steered message into the running reply.
In a chat with several teammates, it goes only into a reply of the teammate it is for: the one you mention, or the chosen one when you mention nobody.
A message that mentions several teammates waits, and then goes to each of them.
The teammate is told to answer it first, in a short message of its own before its next step and not only in its thinking, and then to go on with the work.
The teammate's name appears again below your message.
Each arrow opens the steps for just that part of the reply.
**Copy message** copies that part's text.
With **Show only a reply's last text** on, the last text of each finished part stays visible.
A task that started above your message stays there while it runs.
Use **Stop** on the last part to stop the reply.
The files card and **Show stats** on the last part cover the whole reply.

Claude Code takes one while it uses a tool.
A command, sub-agent, web search or other tool that runs then moves to the background and goes on there, its step says **Moved to the background**, and its result still reaches the teammate.
While Claude Code writes or thinks, the message waits for its next tool, and while a permission or question waits for you, until you answer it.
This needs Claude Code 2.1.286 or later; on an earlier one, the message waits for the reply to end.
fx should too, though no one has seen it yet; on fx, one with an image waits for the reply to end.
On other providers, a steered message waits as a queued one, and the list says why.

![A working reply whose command says Moved to the background, with the steered message under it and the reply going on after it](/screenshots/messages-steer-moved.png)

### Waiting messages

Messages waiting their turn show above the box, each as your message with **Waiting** under it.
A message with files also shows how many beside it, and one with only files shows the count as its text.
Point at **Waiting** to see how it goes: queued, steered, or what a steered message still waits for.
While a message is listed there, you can edit it, remove it or send it at once with **Send now**.
A steered message leaves the list once TeamRun hands it to the reply, and from then on you can't take it back.
A message that couldn't be sent shows why in its place.

![A waiting steered message with the tip of its Waiting open: it waits until Claude Code uses a tool or the reply ends](/screenshots/messages-waiting-reason.png)

Your messages go first: each is answered right after the running reply, in the order you wrote them.
Messages from other chats and finished background work wait until yours are answered, also those that came earlier, and then go in the order they came in.
Each has a row at the end of the chat that says it waits, such as **From Mira · waiting · The patch for item 2 is ready**, until its turn comes.
What's answered or steered before it goes above it, so the chat always reads in the order things happened.

To give one to its teammate now, press **Steer** in its row, left of the trash can.
It goes into the running reply as an [urgent message](#urgent-messages) does: nothing stops, and the message shows inside the reply where the teammate read it.
Until the reply can take it, the row says **steering**, such as **From Mira · steering · The patch for item 2 is ready**.
Your own waiting messages still go first, and the other messages keep their order.
If the reply ends before it takes the message, the message goes into the teammate's next reply or gets its own turn.
**Steer** shows only on a message that can go in, while a reply runs that can take one, on Codex, Claude Code, Grok and Pi.
It doesn't show on these messages, which wait for their turn:

- one to several teammates, since each of them answers it
- one sent as urgent, which goes in by itself
- one from a teammate who may do less than the running reply
- one the teammate does together with work that another reply handed over
- any message while the running reply takes none before it ends, as on a Claude Code before 2.1.286

![Two waiting messages at the end of a chat: the one from Mira says steering, and the one from Bob waits, with the Steer button and the trash can at the end of its row](/screenshots/messages-steer-waiting.png)

The rows show while the line or name row they belong to is open.
While it's closed, it counts them and says whose they are, such as **2 waiting from Mira and Bob**; click the count to show only the waiting ones, and again to hide them.
In a narrow chat, or with more than two senders, it shows only the number, and pointing at it names the senders.
A steered message that can't go into the running reply gets the same place.
A reply to another of your messages that waits for its turn, such as a second teammate you named, still goes before your next message.
While a reply waits for your answer, your message to another teammate goes ahead.

A teammate that works for a long time learns that messages wait for it.
Once one has waited for five minutes, TeamRun tells the teammate how many wait, from whom and since when, but not what they say.
The teammate can then take them into its reply, yours first, or go on and leave them for the end.
A queued message of yours that it takes in is still one for later: the teammate answers or notes it, and does its work in the order you asked for.
This works with Claude Code, Codex, Pi and Grok.

Background tasks and sub-agents that ended while the teammate was busy go to it together, in one turn, and the chat shows them in one line, such as **2 tasks finished · 1 sub-agent · 1 failed**.
Open the line for a row for each of them, and open a row for what that one left.
When the provider names a task but gives no result, its row says **Finished** above the answer.

![Lead's name row opened on a row that counts its background work, and Lead's two texts with one row between them that says 2 tasks finished, 1 sub-agent, 1 failed](/screenshots/messages-notices-closed.png)

![The same row opened, with a closed row for the unit tests, the sub-agent that checked the links and the build that failed](/screenshots/messages-notices-opened.png)

![The failed build's row opened too, with the build's output under it](/screenshots/messages-notices-failed.png)

Each one's menu, which shows when you point at the message, and always when the message couldn't be sent, has:

- **Edit:** change its text.
  (Up in an empty box edits the last one.)
  While you edit, **Cancel** and **Save** take the place of the buttons under the box.
  Enter or **Save** saves; Escape or **Cancel** leaves it as it was.
  If you close the tab or open another chat first, your changed text goes into the message box as a draft.
  You can't add files to a waiting message.
- **Send now:** stop the replies and send it at once.
- **Remove:** take it back.

While TeamRun is sending a waiting message, its menu is gray and Up doesn't open it.
Point at **Waiting** to read "This message is being sent."
If the reply can't take the message, it waits again and you can change it as before.

![A waiting message whose menu is gray, with the tip of its Waiting open: This message is being sent](/screenshots/messages-waiting-going.png)

If the message goes out while you're editing it, the edit closes and the message stands in the chat as it was sent.
Text you had changed stays in the message box, below a draft that was already there, and you can send it as a new message.
Text you hadn't changed isn't kept a second time.

If TeamRun shows only a preview of a long waiting message, you can send the whole message or remove it.
**Edit** is unavailable so the preview can't replace the full text.

Waiting messages stay through a restart.

### Reminders

A Claude teammate can set itself a reminder, such as to look at a build again in an hour.
When it's due, the teammate starts a new reply, also after a long pause.
A reminder that came due while TeamRun was closed or the computer slept starts its reply afterwards, once, and tells the teammate the time it was due.

**Background tasks** lists the reminders that wait, and you can [cancel one](approving.md#reminders-that-wait) there.
You can also ask the teammate to cancel one: it finds all its reminders in the chat, also those it set before its session was renewed.

When a provider is turned off, its teammate's reminders start on the next provider of the teammate's [Sustain](sustain.md) list.
When you stopped the teammate's last reply, or no provider it has can reply, a one-time reminder shows in the chat with its time and the reason, and starts no reply.
A repeating reminder ends by itself, 7 or 30 days after it was set, depending on the version of Claude Code that set it.

![A reply that says 1 reminder on the line under the teammate's name, and a row that says Reminder for 12:08 PM and that its provider is turned off](/screenshots/messages-reminders-closed.png)

Open a row to read the reminder's words.

![A reminder's row that says Reminder for 12:05 PM above the reply it started, and a second row for 12:08 PM that says its provider is turned off, each opened on its own words](/screenshots/messages-reminders-opened.png)

### A message with a red note

A red note in place of **Waiting** means the message didn't go, or TeamRun couldn't tell whether the running reply got it, such as when TeamRun stopped right then; the note says which.
TeamRun never sends such a message again by itself, so the reply can't get it twice without you knowing.

If TeamRun couldn't tell, check the reply first:

- The reply has read it: choose **Remove**.
- The reply hasn't read it: choose **Send now**, or **Edit** to change it first.
  An edited message waits its turn again.

While the disk is too full to save what happened to a message, TeamRun refuses all three; free some space and try again.

![Two waiting messages above the message box: under the first one a red note says TeamRun couldn't tell whether the reply got it, and the second one shows Waiting](/screenshots/messages-waiting-uncertain.png)

![Two waiting messages above the message box, each with Waiting under it, with one's menu open: Edit, Send now and Remove](/screenshots/messages-waiting.png)

## Flags for you

A teammate can put one line in front of you, for something to decide or look at that can wait while it works on.
A question it can't go on without still comes as a [question card](approving.md), and shows **Waiting for you**.

A blue dot, **For you, no rush**, marks the teammate, the chat's row and the chat's tab.
It's still once the teammate has finished, and fades in and out while it works on.
If the teammate also can't work or is at its usage limit, the blue dot stays until the running reply ends, and then the red ring takes its place.
Click the dot in the Projects view, or choose **Show what's for you** in the row's menu, to open that chat at the message the line came with.

![The Projects view: Ada with a still blue dot, Leo with a blue dot halfway through its fade, Mia working in green and Zoe idle](/screenshots/messages-flags-dots.png)

The line shows above the message box, and on the page [Today](today.md):

![A teammate's question on a line above the message box, with a blue dot, Answer and Done](/screenshots/messages-flags.png)

- Click the line to go to the message it came with.
- **Answer** quotes the line in the message box, and names the teammate if the message would otherwise go only to others.
  That flag goes once the message, with the quote still in it, reaches the teammate who raised it.
  While the message [waits](#waiting-messages), the flag stays, and removing the message changes nothing.
  A teammate can suggest the answer: **Answer** then puts the quote and that answer under what you already wrote, with the answer selected.
  If what you wrote ends in code you haven't finished, such as an open code block, they go above it.
  Press Enter to send it, or type to replace it; nothing is sent by itself, and Undo takes it out again.

  ![A message box with the person's own sentence, the quoted line under it, and the suggested answer selected](/screenshots/messages-flags-answer.png)

- **Done** ends the flag without a message.
- With more than one flag, the box shows the newest, and a button such as **2 more** opens the rest.

A flag that a teammate of this chat raised in another chat shows there too, under the chat's own, with that chat's name in front.
Click it to open that chat at the message it came with, where you can answer it or choose **Done**; a double-click, or Ctrl+Enter (Cmd+Enter on macOS), also keeps that chat's tab open.
The newest three show, and **Show 2 more** opens the rest in place; [Questions from other chats](settings.md#chat-details) sets how many.

![A teammate's question above the message box, and under it three from other chats, each with its chat's name, then Show 2 more](/screenshots/messages-flags-other-chats.png)

You can also answer in your own words: with each message, the teammate gets its open flags in that chat, and removes those you answered.
A teammate has at most five open flags, and can take one back once it no longer matters.

## Stop

**Stop**, beside Send while a reply runs, stops the chat's replies that ran when you chose it; it reads **Stopping…** until they've stopped.
Replies that wait for their turn keep their place, and the next one starts.
When a reply ends just as you choose Stop, the one that starts after it runs on.
A reply that waits for your answer isn't stopped with the others: answer it, or use its own Stop.
A Claude teammate's [reminders](#reminders) start no reply after you stopped its reply, until its next one.
You can also press Escape in the box, or Ctrl+. on Windows and Linux and Cmd+. on macOS, which is **Stop the running reply** in the Chat menu.
Each reply also has its own **Stop**, beside how long it has worked.

A message counts as sent once it is saved on the disk.
When that takes longer than a second, **Stop** shows for it too: it takes the message back, and its text returns to the box.
A message from the queue stays in sight above the box all the while, and after Stop it stands there as not sent.
When a full disk stops it from going out, it waits there and goes out by itself once the disk works again.
While a reply runs, that Stop takes back only the message; choose Stop again to stop the reply.
A message you took back never goes out later.
Only when a message from the queue can't be put back because the disk doesn't work, a restart may still send it; a notice says so until it is saved.

A reply of a teammate you asked that waits for its turn says **Waiting** after its name.
**Remove from queue**, the bin at the end of that row, takes it out of the queue, and stops it when it has started in the meantime.

![Lead's running reply with Stop at the end of its name row, and under it Bob's row, which says Waiting and ends with the bin, Remove from queue](/screenshots/messages-waiting-teammate.png)

When a background task starts a reply that joins the one above it, the line right above the new reply says what it does, with the **Stop** that ends it.
When that reply joins after you chose Stop, choose Stop again to stop it too.
The name row above keeps how long the ended replies worked.
Once the new reply ends, its steps and its text come under theirs and its time is added to the name row, as in the second picture below.

![Four replies from Lead under one name with how long they worked, each with its step above its text, and under them a line that says Build the package, with Stop, while the fifth reply runs](/screenshots/messages-working-line.png)

![The five replies once all ended, each with its step above its text, under one name row that says Worked for 5s](/screenshots/messages-working-line-ended.png)

If a Claude Code reply hasn't ended within 8 seconds of your Stop, TeamRun closes that Claude Code, which also ends the background tasks it was running.
It doesn't do that while the same Claude Code works on another reply that you haven't stopped.
Your next message starts Claude Code again and goes on with the same conversation.

When you choose Stop before Claude Code got your message, the message isn't sent to it.
It stays in the chat, and its reply says **Cancelled**, so you can send it again.
Claude Code sees it only as part of the chat so far, when you send your next message.

### Stop agents

**Stop agents**, Ctrl+Shift+. from any app while an agent works, ends every running reply in every chat, as if you chose each one's **Stop**.
A reply that waits for your answer ends too, and its question goes away.
A command that's part of a stopped reply ends with it; only a background task goes on.
The stopped replies don't start again.

Until you choose **Resume**, nothing starts by itself:

- A message you send starts its reply, and its hand-offs run, but its teammate can't use TeamRun's tools yet.
- Waiting messages stay where they are.
  **Send now** sends one at once, whoever queued it; a program that asks for it from outside TeamRun's window leaves it waiting.
  A waiting message that a program outside the window changes waits for **Resume** or your **Send now**.
- A background task or sub-agent that ends, and work this chat waits for in another chat once it ends, wait above the message box.
  Each has a line that says **Waits for Resume**.
- A message from another chat, the command line or another app shows in its chat as usual, and its reply waits there for Resume.
  A message you send in that chat still starts its reply at once.

On **Resume**, the waiting messages go in their order, and each teammate hears what ended while agents were stopped, with each command's id.

![Three lines above a waiting message, each with a pause sign: a background task, a sub-agent and the work in another chat ended, each Waits for Resume](/screenshots/messages-stop-agents.png)

## A reply's name row

A finished reply's name row shows its time and, when it ran steps, how long it worked, and **Copy message** and **Show stats** beside them when you point at or focus the reply, as [When a reply ends](approving.md#when-a-reply-ends) tells.
**Copy message** copies the reply's text, so a reply with no text, such as one that failed before it wrote anything, has none.
Its **Show stats** takes that button's place.
A reply still being written has neither until it ends.

![A question, then a reply that failed after one command step and before it wrote any text, its name row with how long it worked, Show stats and Failed, and no Copy](/screenshots/messages-footer-no-text.png)

Replies of one teammate that stand under one name read as one answer.
Their lines are as far apart as two paragraphs of one reply, and their name row speaks for all of them, up to the next line from another chat or of this chat's own work.
It has one time, the first reply's, one **Worked for** that counts the work of all of them, and one **Stop** while any of them runs.
While any of them works or asks for a permission, it says **Working for** and the time since the first one started, as a [line of messages from other chats](#several-messages-from-other-chats) does.
**Copy message** and **Show stats** are beside that time, and show when you point at or focus any of the replies; nothing comes under the last text.
Its **Copy message** copies all their texts in order, with an empty line between them.
Its **Show stats** shows the totals first, then a line for each reply; a total that only some of them reported says so, such as `$0.05 from 1 of 3 replies`.
A reply that a background task started and that had nothing to say isn't in the chat, but its time and usage count, and its line starts with **No text**.
**Time in background** adds up how long their background work went on after them, and counts work that ran at the same time once.
When the replies are from more than one day, each line shows its date too.
With more than about 950 messages from the first of them to the last, **Copy message** and **Show stats** take only the replies TeamRun has read, and the panel says so; it also says when the ones before or after them aren't read yet.
While one of them is still being written, the name row shows how long the work has taken, and **Copy message** and **Show stats** come back when it ends.
A panel you opened from **Show stats** stays open until you close it, also when another reply joins.
A reply with its own name row, such as one after a note, has its own time and buttons.
A reply right under a line from another chat has no name row of its own, also when it answers your message or starts with a step.
The line speaks for it: its time joins the line's, and its **Copy message** and **Show stats** are at the end of the line's row, after the time.
While it is still being written, the line's row shows what it is doing, with **Stop**.
The line's **Copy message** takes only the replies below it, up to the next line or name.
Only a reply that needs its own name keeps it there, such as the first one after your message, one that failed or one that came much later.
Replies right under a line of this chat's own work, such as the commands a teammate ran in the background, have no name row either: they join that line, their **Copy message** and **Show stats** are at the end of its row, and that **Copy message** also takes only the replies below the line.
The steps of the replies below a line stay in their place under it, also when you open the line.

The files these replies edited are in one card under the last of them.

![Three replies from Builder under one name, and one folded card under the last that says two files were edited](/screenshots/messages-joined-files-folded.png)

A file that several of them edited is listed once, with the lines they added and removed added up: a line added by one reply and removed by the next counts as both.
Open the file to see each reply's change to it, in order, with a gap between them.
What you opened in the card stays open when another reply joins.

![Three replies from Builder under one name, and one card under the last that lists two edited files, one open with the changes of two replies](/screenshots/messages-joined-files.png)

![A question, then two replies from Builder under one name, as far apart as two paragraphs, with one Copy and one Show stats beside the time on the name row](/screenshots/messages-footer-joined.png)

The time on the name row is the first reply's.
A message shows when it arrived.
A reply shows when it started, even if the message waited in the queue.
While a reply waits, it shows when the message arrived.
If it stops before it starts, it shows when it stopped.
Point at a later reply, or move the focus into it, to see its own time, level with its first line.
The time is to the left of the reply, and in a narrow window its **AM** or **PM** goes under it.
Nothing moves as it comes and goes, and it stays away while the chat scrolls.

![Two replies from Builder under one name in a narrow window, the name row with the first reply's time and how long both worked, and the second reply's time on its left, AM under it, while a link in it has the focus](/screenshots/messages-footer-time.png)

### Only the last text

With **Show only a reply's last text** on, as it is by default under **Settings › TeamRun › Chat details**, everything of one teammate under one name is one answer, also when lines from other chats or background tasks stand between its replies.
A line that holds another teammate's reply doesn't fold.
Every finished reply under the name shows its last text, and its steps and earlier texts fold under the name row, which says what it holds, such as **Worked for 21s · 1 message from Ada · 8 tasks finished**.
A text you listed as empty, such as a period, is skipped, however many of them it ended with, and the one before it shows.
A reply whose texts all count as empty shows none, whichever message it answers.
Whatever folds can always be opened: the name row opens as soon as anything under it is folded, also earlier texts of a reply that ran no steps.
In a narrow chat the row shortens its words first, such as to **21s · 8 tasks finished**, and leaves out the count where that doesn't fit either.
While its replies' background work runs, the row keeps **Worked for** and its time whole beside that work's count and leaves out what it holds first.

![A request, then Builder's name row, which says how long it worked and counts three background tasks, over the last text of each of its four replies](/screenshots/messages-last-text-closed.png)

These stay in view, whatever comes after them:

- the last text of every finished reply, and the answer to your own message;
- the first text a teammate writes after a message you sent into its running reply, and the answer it gives you, which stay under that message;
- a question or a permission, an error, a plan, a page, an image, an attachment, and a message to another chat that wasn't sent;
- a reply that still works, with its live step, which gives way to that reply's answer once it ends.

A reply that failed or was interrupted starts its own name row, so what comes before it and what comes after are two answers.
A reply you stopped shows its last text like any other finished reply.

Click the row to read everything in its place, laid out as with the setting off: the lines, the texts and the steps between them, where several steps in a row share one row that opens to them.
The texts that also show while it's closed stay bright, and the others are greyer.
What you opened stays open when another reply joins.
Find, a link to a message and a jump to a step open the row by themselves when what they show is folded; a last text in view needs no opening.
**Copy message**, **Show stats** and the edited files count every reply under the name.

![The same replies opened, the texts that were folded greyer, with a line for each background task and the steps between them](/screenshots/messages-last-text-opened.png)

## Move through a long chat

Drag the scrollbar to get far up or down in a long chat.
Where the messages aren't loaded yet, grey bars stand in their places, about as long as each message, with yours at the right.
Beside the scrollbar you see the day and time of the message at the top.
Stop or let go, and the messages take the places of their bars.

![A chat whose scrollbar is dragged, with grey bars in the messages' places and the day and time beside the scrollbar](/screenshots/messages-scrollbar.png)

With the wheel, the trackpad and the keys, a chat scrolls without bars.

## Attach files

Choose **Add files** (the **+** in the box), or paste or drop files on it.
You can attach up to 10 files to a message: up to 10 MiB per image and 100 MiB per other file.
Pasting more than 262,144 characters of text attaches it as a text file, `pasted.txt`, instead of filling the box.
Cells copied from a spreadsheet come with a picture of them; TeamRun pastes their text and leaves the picture out.

If no one in the chat takes images, or a teammate's model doesn't, the box says so before you send.
Your message lists each attached file on its own line, in order: its icon, its name and its size.
A long name ends in "…" and the size stays; hover over the line for the file's full path.
Clicking an attached document, text or data file opens it in its usual app; any other file, such as a program, is shown in its folder and never run.

TeamRun checks links on its attachments folder and on the folders and files inside it.
It won't write or clean up through a link it can't read or one that points to a Windows network path such as `\\server\share` or a device path.
A mapped drive letter or a network volume mounted under a local path counts as a local path for this check.
If this blocks an attachment, the message box or draft notice explains how to fix it.

## Images in a chat

An image you attach, or one a teammate's reply links or writes with its own file tools, shows in the message, up to 4 written ones under a reply.
Images a reply's commands changed, such as a branch switch, a build or a script, show only in its list of changed files.
A reply's images sit side by side when the chat is wide enough, and wrap to the next line otherwise.
An image's name shows under it, except for a reply's only image when its last paragraph already links that image.
If that image can't be loaded, the reply says only that the preview could not be loaded.

![A message with two attached files, each on its own line with its size, and Builder's reply with its plan, the page it showed as one line, and two charts side by side](/screenshots/messages-results.png)

A picture a reply shows in its text can be in the chat's folder, in one of its [extra folders](projects.md#extra-folders) or in its [scratch folder](projects.md#scratch-folders).
For a picture anywhere else, the reply names the file and says that it's outside the chat's folders; TeamRun doesn't read it.

![A reply with a chart from the chat's scratch folder, and a line in place of a picture that is outside the chat's folders](/screenshots/messages-picture-outside.png)

A picture whose file says how dense it is shows at its real size, so the text in a screenshot is as large as it was on the screen.
72 dots per inch is a normal screen, and so is anything up to 100; 144 is a screen with twice the pixels, such as a Retina display.
A picture without a density, or with one under 72 or over 288 dots per inch, shows one pixel for each pixel of the chat.
Either way it is never wider than the messages, and opening it shows all its pixels.

![A reply with a screenshot of twice the density, its text as large as the reply's own](/screenshots/messages-picture-density.png)

TeamRun reads the density from a PNG's physical pixel size, a JPEG's EXIF or JFIF resolution, or a WebP's EXIF resolution.
Some tools that take screenshots leave it out, and a picture pasted from the clipboard can lose it.
You or a teammate can mark a screenshot of twice the density on macOS with `sips -s dpiWidth 144 -s dpiHeight 144 shot.png`, and on any system with [ImageMagick](https://imagemagick.org) with `magick shot.png -units PixelsPerInch -density 144 shot.png`.

Click a picture to open it: in a popup by default, or in a tab, as the **Open images** setting chooses; see [Settings](settings.md#images).
Right-click it for **Open modal** or **Open in a new tab**, whichever a click doesn't do, **Copy Image** and **Download Image**.

The popup has **Previous image** and **Next image** for the message's other images, **Zoom in**, **Zoom out** and **Fit image**, from 10% to 400%, and **Copy Image** and **Download Image**.
Its keys are on [Keyboard shortcuts](shortcuts.md#in-an-image).

## Slash commands

A message that is only a `/` command, such as `/review src`, goes to the provider as its own command, when the provider lists it.
A command the provider doesn't list gets a note naming the commands it does list.
A command goes alone, without files.

Three commands are TeamRun's own:

- **`/compact`** summarises the teammate's context, so a long chat can go on.
  `@Codex /compact` compacts only Codex.
  Not every provider can; see [What each provider can do](provider-features.md).
- **`/logout`** signs out the provider of the teammate your message would go to, after you confirm, where TeamRun can sign it out.
  `@Codex /logout` signs out Codex's provider.
- **`/reset`** starts a teammate's session in the chat afresh, as [Reset session](teammates.md#teammates-in-a-chat) does.
  Alone, it resets the teammate your message would go to; `/reset @Codex @Reviewer` resets each one named.
  In an organization's panel that sends to several teammates at once, `/reset` isn't sent; open a teammate's chat to reset its session.
