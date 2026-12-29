# Teammates

A teammate is an AI agent you've given a name and a role: for example Builder on Claude Code, and Reviewer on Codex.
You call a teammate with `@` in any chat, put it in teams in your [organization](organization.md), and it answers on the provider, model and settings you chose for it.

## Open Teammates

Choose **Manage teammates** in the View menu, at the end of a chat's **Add chat member** menu (the **+** in the members bar), or in Settings › TeamRun under **Teammates and providers**.
The **Teammates** tab lists everyone you've made, with each one's **Name**, **Provider**, **Model** and **Effort**.

![The Teammates tab, with four teammates](/screenshots/teammates-tab.png)

Each teammate's row has **Edit**, **New chat** (a new chat with that teammate) and **Delete teammate**.
A row can also say:

- **Used up, back at** and a time, while its provider's plan is used up (see [When a limit is used up](providers.md#when-a-limit-is-used-up));
- **Not offered right now**, when the provider no longer lists its model: choose another model;
- **Unavailable**, when its provider can't run it, such as a provider that was removed.

## Add a teammate

1. In **Teammates**, choose **Add teammate**.
2. Fill in the dialog:

   | Field | What to put |
   |---|---|
   | **Name** | What you'll @mention, such as `Builder`. Letters, digits, dashes or underscores, with single spaces between words, up to 100 characters. |
   | **Provider** | Which of your providers answers for it. |
   | **Model** | One of the models the provider lists, or **Default model**. **Refresh models** asks the provider again. |
   | **Effort** | The provider's own levels, with **Recommended** on its default, or **Model default**. |
   | **Speed** | Only when the model has speeds, such as Standard and Fast. |
   | **Context window** | Only on providers that let you choose it: when a long chat is summarised. |
   | **Permission mode** | How much it may do without asking you, in this provider's own modes. See [Permission modes](permissions.md). |
   | **When usage runs out** | Whether it carries on elsewhere at a usage limit. See [When usage runs out](sustain.md). |
   | **Role (optional, Markdown)** | Who it is and how it works, in your own words, such as "You review every change for bugs and missing tests, and say what to fix." |

3. Choose **Save**.

![Edit teammate for Reviewer: Name, Provider, Model, Effort, Context window, Permission mode, When usage runs out, Hand off to and Role](/screenshots/teammates-dialog.png)

**Default model** follows the provider: when an update brings a newer default, the teammate moves to it.
A model you pick by its version stays that version after an update, until you pick another one.
A teammate you saved before TeamRun kept versions stays on the version it shows when TeamRun first reads the provider's models.

![The Model list: Default model, now GPT-5.5-Codex, is chosen, and GPT-5.5-Codex, GPT-5.5 and GPT-5.5-Mini can be picked by version](/screenshots/teammates-model.png)

The Role is the teammate's standing instruction: TeamRun gives it to the teammate with your messages.
Each teammate also reads your instruction files, such as `AGENTS.md` or `CLAUDE.md`, as its provider's own tool does; see [Instruction files and memory](tools.md#instruction-files-and-memory).

Each teammate gets an avatar colour of its own, given in turn in the order you made them.

## Change or delete a teammate

- **Change:** choose **Edit** on its row, change what you need, and **Save**.
- **Delete:** choose **Delete teammate** on its row and confirm.
  It leaves every chat and every organization; its earlier messages keep its name.

A chat can keep its own permission mode, model, effort or speed for a teammate, chosen under its message box.
A change here doesn't reach that chat, so Edit teammate names it under the setting, with what it uses there.

A new provider is different, since each provider has models and permission modes of its own.
A chat on the teammate's own provider then forgets its model, effort and speed, and a permission mode chosen there becomes the new provider's closest one that allows no more.
If the teammate has already answered in that chat, a line there says that its next reply starts a new session, or goes on in the one it had with that provider before.
When a teammate is moved without a mode being chosen, such as by another teammate, its own mode comes along the same way, and between two accounts of one provider it stays as it is.
A line in the chat says when the new mode allows less than before.
If the new provider has no mode that strict, TeamRun names the chat and changes nothing: choose a mode there that allows more first.

![Permission mode in Edit teammate for Reviewer, with a note that the chat Trail notes keeps its own choice: Read Only](/screenshots/teammates-chat-choice.png)

A changed **Role** counts from the teammate's next reply, in the chats you already have too.

To use another account of a teammate's [Sustain list](sustain.md#moving-a-teammate-yourself) in all its chats, choose **Move to provider** in its row's menu in the Explorer; nothing in its settings changes.

You rename a teammate here only, not in the Organization view.

## Teammates in a chat

- **Call one:** type `@` and its name; the list offers your teammates, with those not yet in the chat under **Other teammates**.
  A teammate you mention joins the chat and answers.
- **See who's in:** the members bar at the top of the chat shows each member.
- **Add one without a message:** **Add chat member** (the **+** in the members bar).
  A teammate's [Organization chat](organization-messages.md#organization-chats) has none: only that teammate is in it.
  With no teammates yet, its **Manage teammates** takes you to where you make one.
- **Take one out:** open its avatar's menu and choose **Remove from chat**.
  (Not while the chat is working.)
- **Change its model for this chat:** open its avatar's menu, choose **Model and effort**, and pick the model, effort or speed it uses in this chat, from those its provider offers.
  Its other chats keep what they use.
  **Use Reviewer's own settings**, with the teammate's name, goes back to its own model, effort, speed and provider.
  To let it use another provider in this chat, use the [picker beside the message box](messages.md#choose-the-model-effort-and-speed).
  The chat's history says who changed what, and when.
- **Move the chat to another account:** in the Explorer, open the chat's row menu and choose **Move to provider**.
  Each teammate that has the account in its [Sustain list](sustain.md#moving-a-teammate-yourself) goes on there, in this chat only.
- **Start one afresh:** open its avatar's menu and choose **Reset session**.
  The teammate starts a new session in the chat, without what it remembered of it.
  The chat's history marks the place with a line such as "Reviewer's context reset by you · 10:42".
  The chat and its history stay; only what the teammate keeps in mind starts over.

![A chat's members bar: Builder, Codex and Reviewer, and the + to add one](/screenshots/teammates-members-bar.png)

How teammates answer, hand work to each other and message other chats is on [Write to your teammates](messages.md).

## A teammate's status

Wherever TeamRun shows a teammate's status, in the Explorer's organizations and on its card, it's one of:
**Working**, **Waiting for you**, **For you, no rush**, **Idle**, **Can't work** or **Usage limit**.
What each means is on [Organization](organization.md#status).
