# Message your team

From the Organization view you can talk to one teammate, or send one message to a whole unit, to every leader, or to everyone, and follow each answer.
How to build the organization is on [Build your organization](organization-build.md).

## Choose who gets it

The panel beside the tree is where you write.
Its **To** choice says who gets your message:

- **All leaders and your direct reports:** each unit's leader, every teammate someone reports to, and each teammate that reports to you, the members of a unit with no leader right under you included.
- **Everyone:** every teammate in the organization.
- **A unit**, such as `App (Team)`: its leader first, then its members.
  Teammates in units inside it aren't included, since its leader passes the message on.
  A unit with no leader also sends it to the leaders of the units inside it, and to anyone else inside it who reports to someone above it.
- **One teammate**, such as a leader, shown as `Builder (leads App)`, or a member by name.

You can also choose from the tree itself: click a unit's name, or a teammate's name on its card.

![A message to the App team typed and ready to send, with Goes to 2 teammates, and Builder and Tester listed under To](/screenshots/organization-message.png)

## Hide the panel

To give the tree the whole width, choose **Chat** in the organization's header.
Choose it again to bring the panel back with the same recipient, the message you were writing and the place you'd scrolled to.
The command search's **Hide organization chat** and **Show organization chat** do the same.

Each organization remembers its choice, also after you restart TeamRun; a new one shows the panel.

## Send a message to a group

1. Under **To**, choose a unit, **All leaders and your direct reports** or **Everyone**.
2. Type your message.
   Above the box, TeamRun says how many teammates it reaches, such as **Goes to 2 teammates**.
3. Choose **Send**.

Each teammate gets its own copy in its own Organization chat, and answers with its own model and settings.
`/` commands work as they do in a chat, except `/reset` and `/logout`: open one teammate's chat for those.

While the message is out, **Recipients** lists each teammate with how its reply is going: **Queued**, **Replying**, **Waiting for permission**, **Replied**, **Failed**, **Stopped** or **Interrupted**.
One that hasn't answered anything yet shows **No reply yet**.
Choose a row to open that teammate's chat in the panel.

A teammate still answering an earlier message gets yours as soon as it finishes: your copy waits behind that reply in its chat, and its row shows **Replying** until then.

### Stop a group message

While a group message is being sent or answered, **Stop** shows beside **Send**.
Stop halts all of it:

- teammates it hasn't reached yet get nothing, and show **Stopped**;
- each reply already running stops;
- a copy waiting behind another reply is taken back.

You can send the next message at once.

If a group message reached some teammates and failed for others, it goes back into the box, and a line above the box names the ones it missed.
Sending the same text with the same files again goes only to them; once you change the text or the files, it goes to everyone.

## Talk to one teammate

Choose a teammate under **To**, or click its name on its card: the panel shows that teammate's Organization chat, with its history and its composer, and only that teammate answers.
That chat's own tab works the same way.

An `@name` you type there is plain text: it calls no one else.
To bring another teammate in, message it, or a unit, from **To**.
The same goes for the teammate's own replies: a line such as `@Reviewer, please check this.` starts no one there.
TeamRun tells the teammate once, in a new turn, so it can send the work to the other teammate's own chat instead; see [Messages to other chats](messages.md#messages-to-other-chats).

![The panel beside the tree showing the chat with Reviewer](/screenshots/organization-one-teammate.png)

## When a teammate waits for you

When a teammate's reply waits for you to answer a permission card or a question, its manager's Organization chat says so in a line with the teammate's name and the time.
Choose the name to open the teammate's Organization chat; when it waits in another chat, or in one you renamed, the line also shows that chat's title, which opens it.
Under the line, each request of that reply has a row of its own, oldest first, and you can answer there without leaving the chat:

- **Allow** and **Deny**, with the request's own words for them, answer a request at once.
  The request has up to four lines of its own, which break only at spaces, so an option such as `--retries` stays in one piece.
  **Allow** shows only when TeamRun knows that the row holds the whole request, with every input the teammate sent, and those lines fit it without cutting.
  When a Codex command runs in another folder than the chat's own, the row names that folder on a line of its own under the command, after an icon and **Folder**, so no command's own text can pass for it.
  An ACP agent's terminal command shows its folder the same way.
  The row leaves out two things that change nothing in what runs: the provider's own kind of request, which the card names, and Claude's own note about a command.
- **Review** shows instead of **Allow** for everything else.
  That includes a command with a time limit or another input the row doesn't show, a second line, a warning, a reason, a sub-agent, and a request from an earlier version.
  A request that nests too deeply to show whole also says **Part of it can't be shown**.
  It opens the request's own card under the row, with every option it offers.
- **Answer** opens a question's card.
  The question's own words open and close the card too, with an arrow after them that points down while it's open.
  The open card starts with its answer field, since the whole question already shows above it.

Only the oldest request can be answered; the ones after it say **Next:** and can be opened to read until their turn comes.
A request that just came up takes no answer for half a second, so a click or key meant for the one before it doesn't reach it.
After an answer by keyboard, the focus moves to the next request, or to the message box when none is left.
Once a request ends, its row becomes one quiet line.
It names the folder when that isn't the chat's own.
**Allowed once by you** or **Denied by you** shows your answer.
**Denied by TeamRun** means the permission mode prevented the action.
Open the card to see whether the mode changed while the request waited or already ruled it out.
**Expired** means nobody answered in time.
**Withdrawn** means the request ended before anyone answered.
The card says if the reply stopped or the teammate took the request back.
For a module request, the card says “This request was withdrawn before it was answered.”
Stopping agents or switching off a module can also withdraw its requests.
Several answered permissions in a row fold into one line, such as **3 commands allowed once**, which opens to list them.
Once no request of that reply waits, they all leave the bottom of the chat.

A request you answered while the manager's reply was running goes into that reply's top line, after the messages it sent, such as **Working for 3m 39s · 2 messages to Bob, Cleo · 1 request allowed ›**.
It stays there when the reply ends.
Open the reply to see each request at its place in time, with the teammate's name.
With [**Show only a reply's last text**](messages.md#only-the-last-text) off, the reply shows them there without being opened.

![Ann’s opened reply, whose top line counts one message to Bob, one request allowed and one denied, with both of Bob’s requests between the reply’s texts](/screenshots/organization-request-in-reply.png)

The other requests move into the [line of messages from other chats](messages.md#several-messages-from-other-chats) around them, which counts them by their answers, such as **11 messages from Ann, Bob, Cleo · 5 sent · 2 requests allowed, 1 denied · 11:11–11:17 AM ›**.
With no messages around them, they get such a line of their own, such as **1 request allowed**.
Your own messages never go into the line: each stands by itself, and a request goes into the line on its side of your message.
When a teammate's reply asked you again after you wrote a message, its requests stay under the teammate's line.
Open the line to see each request at its place in time, with the teammate's name.
Choose an answered request to open its card, with the whole request and when you answered.
A request to send keys to a terminal then says **Keys hidden** with the terminal's name, since TeamRun no longer keeps the keys.
It says **a terminal** when no recent step in that chat names it.
If the request was answered in its own chat before your answer arrived, TeamRun doesn't send yours and the row says so.
The row then stays under the teammate's line, whose hand turns into an information mark, so you see what happened.
Choose the teammate's name in the line to open the chat and answer there instead.

![A line in the manager's chat with Bob's name, which opens the chat, the time, and a command under it with Allow and Deny](/screenshots/organization-teammate-waiting.png)

![Bob’s npm test request marked Denied by TeamRun, with the card explaining that the permission mode does not allow the command](/screenshots/organization-denied.png)

![Two answered requests to send keys under a line that counts them, which say Keys hidden: an allowed one names the terminal Build, and a denied one says a terminal](/screenshots/organization-keys-hidden.png)

### Requests of everyone below

While a teammate below waits for you in its Organization chat, a row right above the message box of its manager's chat shows the request.
It shows in the chat of every leader above that teammate, however many levels lie between them, and stays in sight while new messages come.
Each row says who waits and what for, with **Allow** and **Deny**, or **Review** when the row can't show the whole request, or **Answer** for a question.
Choose the name to open that teammate's chat, and point at it to see since when the request waits.
The oldest request stands at the message box, and **4 more wait** beside it opens the others above it.
One answer takes the request away everywhere it shows.

![Five requests above the message box of Lead's chat: Dan's git push, Leo's file change, Zoe's question with Answer, Mia's long command with Review, and Bob's command with Allow, Deny and Show less](/screenshots/organization-requests-below.png)

## Organization chats

Each teammate has one Organization chat in each organization it belongs to, titled like `Organization · Builder`.
Renaming the teammate renames the chat to match, unless you gave the chat a title of your own.
Its tab has the Organization view's icon and only the teammate's name, such as `Builder`, or the title you gave the chat.
Rest the pointer on the tab to see where the teammate sits: the organization, each unit from the top down, then the teammate, such as `Organization · Sample Studio · Development · Builder`.
When two open tabs would have the same name because teammates of two organizations share it, each also shows its organization's name.
Search and the lists of chats show the chat's whole title.
Everything you send it from the Organization view goes there, as your own message.
Only that teammate answers in it, whoever a message comes from and whomever it names, so its members bar has no **Add chat member**.

- **Open one:** in the Explorer, under **Organizations**, choose the teammate's row.
  Or choose it under **To**.
- **Where it works:** a folder you attached to it; otherwise its project's, if you moved it into one; otherwise the organization's default folder; otherwise a folder of its own.
  The teammate's row tooltip shows that folder, but not a folder of its own.
  Its card's details (**Works in**) show its project or attached folder, and otherwise **Its own folder**, also when it works in the organization's default folder.
- **Change where it works:** from the teammate's row menu in the Explorer, or its card's menu in the tree: **Move to project…**, **Attach a folder…**, **Replace the folder…** or **Detach the folder**.
  See [Projects and folders](projects.md).
  The same menu's **Move to provider** changes [the account it works on](sustain.md#moving-a-teammate-yourself).

Organization chats don't show under Chats, Pinned or a project in the Explorer; they live under their organization.
When a teammate leaves the organization, its chat moves to Chats, or to its project, and returns to the teammate's row if you add the teammate again.
When you delete the teammate, its chat stays there as an ordinary chat, which another teammate can join.
If it worked in the organization's default folder, that folder is then attached to it, so it goes on in the same place.

A teammate can also start a chat placed under a teammate or a unit of an organization, such as one for a task it hands out.
Such a chat shows under that teammate or unit in the **Organizations** tree, the newest first, and not under Chats, its project or Pinned.
Open it from its row there; its menu has no **Pin**.
When you delete an organization, its chats stay and show in their project, or under Chats, and go on in the folder they worked in.

## What a teammate is told

Each message you send from the organization reaches the teammate with a line about its place.
Tester, for example, reads:

> The person sent you this message from TeamRun's Organization view.
> In the organization, you are a member of the App department, and you report to Builder.
> No one reports to you.

(Teammates are told "department" whatever the unit's type.)

So it knows:

- which unit it leads or belongs to, or that it's in none;
- whom it reports to: its unit's leader, the nearest leader above, or you;
- who reports to it: each teammate it manages, with the unit that one leads, or that no one does.

When a teammate lists its teammates, it also sees each one's unit and manager in each organization.
Messages in ordinary chats get no such line.
