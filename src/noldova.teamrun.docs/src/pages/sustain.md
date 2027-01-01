# When usage runs out

Sustain keeps a teammate's work going when its account reaches a usage limit.
The work moves on to another account, model and effort you listed for that teammate, and stays there until that one is used up too.
An account has usage again once it resets, and also when you sign its provider in with another account, or when its check shows another plan.
When your bigger plan has the same name as the old one, sign that provider out and in again.
When Codex has given your account a [free reset](providers.md#using-a-free-reset), you can use that to get its limits back.

## Turning it on

Sustain is set per teammate, in the teammate's dialog, under **When usage runs out**.
It is off for a new teammate.

1. Turn on **Continue elsewhere when a limit is hit**.
2. Under **Fallback order**, the first entry is the teammate's own account, model and effort.
   Change it in the teammate's own fields above.
3. Choose **Add** for each entry after it, and pick its account, model and effort.
   Entries can be moved up and down, and removed.
   A saved entry's model and effort can be changed in place; for another account, remove the entry and add a new one.
   When you change the entry in use, the teammate goes on with the changed entry.

![The fallback order of a teammate, with the model and effort of the entry in use changed in its own fields](/screenshots/sustain-edit-entry.png)

To put all teammates on one of your accounts at a time, without a list for each, see [One account at a time](providers.md#one-account-at-a-time).

Your list stays when you turn Sustain off, so turning it back on needs nothing else.

Each entry after the first says what a move to it does:

- **Same session**: the teammate goes on in the same session, on another account or model of the same provider.
- **Same session, not yet checked**: the same, on a provider whose move hasn't been checked yet; Claude Code and Antigravity today.
- **New session with handover**: the teammate starts a new session, which gets a handover of the chat.

### The entry whose usage resets soonest

**Go on with the entry whose usage resets soonest, not the next one in the list** is on by default.
With it on, once the entry in use is used up, TeamRun takes the one of the others whose plan resets earliest, the teammate's own entry included, so usage that would reset unused is spent first.
When an account's plan has just reset, TeamRun reads its usage again before it chooses; an account whose usage it can't read comes last.
With it off, it takes the next one in the list, and after the last one the first again.

## Which providers it works with

Sustain works only with providers whose usage limits TeamRun can read: today, Claude Code, Codex and Antigravity.
Antigravity's Gemini models share one set of limits and its Claude and GPT models another, so an entry on one can take over from an entry on the other.

TeamRun can't read the limits of GitHub Copilot, Cursor, Grok, OpenCode, Pi, fx, Muse Code, Local models or added ACP agents yet.
Grok and GitHub Copilot do show their plan's usage, but Sustain can't run on them yet.
When you add an entry, they show greyed under **Can't read usage limits yet**, and can't be chosen.
A Claude Code or Codex provider with a **Server address** can't be an entry either, and isn't shown there.

A teammate whose own account is on any of these can't turn Sustain on.
Its dialog says, for example, "TeamRun can't read GitHub Copilot's usage limits yet, so neither Sustain nor a hand-off can start for this teammate."
Moving a teammate to such a provider turns its Sustain off.

## What moves a teammate

TeamRun can move a teammate to another entry by itself at a usage limit, when the account it went on with is turned off or signed out, or when you [remove the provider it's using](#removing-a-provider).
You can also [move it yourself](#moving-a-teammate-yourself).
Any other failure shows its error and moves nothing, such as:

- an expired sign-in: sign in again;
- a provider's outage;
- a model that isn't available;
- a short Claude rate limit that isn't a usage limit.

An entry whose sign-in has expired is still used; its turns fail with the sign-in error until you sign in again.

## Which entry a turn uses

A teammate stays on one entry until its usage runs out, in all its chats, also after TeamRun restarts.
Its own entry having usage again, or another one resetting sooner, doesn't move it.
The teammate's dialog marks that entry **In use now**.

Entries on the teammate's own kind of provider go before the others.
So when a Claude Code teammate had to go on with Codex, it comes back as soon as one of its Claude Code accounts has usage, to its own account first.
The same holds for another model of the same account with limits of its own: an Antigravity teammate that went from Gemini to Claude there comes back once its Gemini model has usage again.

Your own choice counts at once: choose another account in the teammate's dialog, and its next reply runs there.
To take a teammate back to its own account while that has usage, choose that account in the chat's provider menu.

In a chat where you chose another provider for the teammate, it starts on that provider.
Once that is used up, the teammate's own entry comes next and then the rest of the list, those on that same kind of provider before the others, and there too it stays until the one in use is used up.
The chat keeps your choice, and what the teammate does there doesn't change the entry it uses in its other chats.
With Sustain off, or with no entry after the first, nothing takes over there either.

To choose any other entry yourself, use [Move to provider](#moving-a-teammate-yourself).

An entry that is turned off or signed out is passed over, the teammate's own too.
So a teammate goes on where it works now when you turn its own account off, and one that was on its own account goes on with the next entry.
It can't answer only when no entry in its list can, and nothing asks you to sign in while another entry works.

A model, effort or speed you chose [for one chat](messages.md) holds on every account of the same provider that offers it, turn after turn.
Where the account doesn't offer that model or effort, or the model counts against another limit of the account than the entry's own, the entry's model and effort are used.
A speed the account doesn't offer is left out.
On another provider the entry's model and effort are used, since your choice was made for the first one; it counts again once the teammate is back.

The [context window](messages.md#context-window) you chose for the teammate goes along to every entry; on another model it only makes the window smaller, never larger than that model's own, and it's the largest one the model offers up to your choice.
A model you picked for one chat runs with its own window instead.

The message box always shows what the next reply uses.
While a teammate works on another provider, its menu there offers no models; choose **Change in the teammate** to open its list.

![The menu under the message box while a teammate works on another provider, saying where its settings come from, with Change in the teammate](/screenshots/sustain-change-in-teammate.png)

A turn never changes entry while it runs.
Each reply shows which account, model and effort answered it.

When no entry has usage left at a turn's start, the turn runs on the first entry and its limit shows as an error.

### Moving a teammate yourself

**Move to provider** sends a teammate on to another entry of its list before the one in use is used up.

- **In all its chats:** in the Explorer, under **Organizations**, open the teammate's row menu, choose **Move to provider** and the entry.
  Chats you moved with **Move to provider** before come along; only a chat where you chose its provider under the message box stays as it is.
- **In one chat:** open that chat's row menu instead.
  Each teammate in the chat that has the account in its own list, or in its provider's [order](providers.md#one-account-at-a-time), moves, in that chat only; the menu says who stays.

Each entry shows how much usage it has left and when it resets, when the provider gives those details, and the one in use is marked.
One that is used up, turned off or signed out can't be chosen, and says so.
**Move to provider** isn't shown for a teammate with Sustain off or with no entry after the first, unless its provider's accounts are in an [order](providers.md#one-account-at-a-time) that is on.

A reply that is running ends on the account it started on; the next one runs on the entry you chose.
There the teammate stays until that one is used up, also on another kind of provider, and then goes on as its list says.
It also goes on when that entry is taken off its list or its provider is removed, turned off or signed out, and doesn't return by itself when that entry is back.
Its own account, its list, its model and effort in each entry, and its permission mode don't change.
When its mode in a chat fits none of that provider's modes, it doesn't move, and TeamRun says why.

### Removing a provider

When you [remove a provider](providers.md#the-rows-menu), its teammates move to the next provider in their Sustain list, as they do when its usage is spent.

- **It was the teammate's own:** the first entry left that can answer becomes their own provider, with that entry's model and effort, and leaves the list.
  A teammate that already worked on another entry goes on there, and returns to a provider of its own kind once one has usage again, unless you moved it there yourself.
- **The teammate worked on it now:** they go on with the entry Sustain would take next.
- **It was only in the list:** the entry goes, and nothing else changes.

The permission mode never allows more than before, in any chat, so an entry whose provider has no such mode is passed over.
With Sustain off, or with no entry left, the teammate stops answering until you give them another provider.
A reply that is running isn't moved; one that waits, and every later one, runs on the new provider with its model and effort.
Each chat where the teammate last worked on the removed provider gets one line, such as "Work was removed, so Reviewer goes on with Spare."
It names the provider of that chat's next reply, which can differ from the other chats' when you moved the teammate there or the chat has a stricter mode.
TeamRun says all this for each teammate before you confirm.
Turning a provider off changes no teammate's own provider and no list.

### The mode on another provider

An entry on another kind of provider runs in that provider's mode that allows the most without going past the teammate's own mode in the chat.
So a teammate whose own mode asks before edits never moves to Claude's Accept edits, and a Codex teammate in Full Access may move to Bypass permissions.
TeamRun compares what the modes allow, never their names, and never picks a provider's plan mode as the working mode.
So a Codex teammate in Read Only skips Claude, whose only mode that just reads is Plan, and the next entry is tried.

An entry whose provider has no such mode is passed over, even with usage left, and the next entry is tried.
An added ACP agent doesn't say what its modes allow, so TeamRun counts each of them as allowing everything, and takes that entry only for a teammate whose own mode allows everything.
When it's the only entry left, the teammate counts as out of usage, so a [hand-off to another teammate](#handing-off-to-another-teammate) can take the turn.

TeamRun checks the mode again right before the provider starts the turn, before a finished background task wakes the provider and again before TeamRun follows it up, before a message is steered into it, when you allow one of its asks, again as your answer reaches the provider, when you approve its plan, by the mode it goes on in, and again right before it leaves its plan mode, when a tool asks for permission, when it sends to another chat, and as soon as you lower the teammate's mode.
If the turn's mode no longer stays within the teammate's own, it doesn't go on in it:

- before the provider starts, the reply stops with a line saying why, such as "This reply didn't run on Claude Code: Reviewer's own mode changed after the reply was prepared";
- when you allow an ask, the ask is denied, or cancelled when it offers no Deny, and the turn stops;
- while the provider runs it, the turn stops with the same reason.

A teammate whose own mode only reads, or that plans first and whose plan isn't approved yet, gets no permission: an ask you allow is denied, or cancelled when it offers no Deny, a tool's ask is denied and a send to another chat is refused, and its turn goes on.

If you turned Plan first on after the reply was prepared, it stops the same way, and sending it again plans first.

Send the message again to run in a mode that fits.

## When a turn stops at a limit

A turn that reaches a limit keeps what it wrote, and the teammate goes on at once, before any reply already waiting, on the next entry with usage left.
It goes on from what it wrote, and the chat shows it as one reply, with [one quiet line](#what-the-chat-shows) where it moved: no error and no notification, since nothing went wrong.
A message you sent meanwhile gets its own reply after that one.

- **Stop** ends the whole reply, also while TeamRun looks for the next entry.
- Each entry is tried once for the same piece of work, so a teammate never goes round the list twice.
- Quitting TeamRun ends the reply when the next entry hasn't started yet, like any reply still waiting.

What the teammate started before the move isn't lost.
When a background command or a sub-agent of the earlier account ends, or a reminder set there is due, the teammate answers it on the entry it uses now.
The same goes for an account you turn off meanwhile.
When no entry can reply, the chat shows the command's or sub-agent's result and says why no reply started.

When every entry has been tried or is out, nothing more starts.
The reply ends with a line such as "Stopped: Claude Code · Work reached its usage limit", which says why each entry was passed over, such as "Every Sustain entry is out: Claude Code · Work resets at 6:00 PM, Claude Code · Personal at 9:30 PM, Codex · Team on Nov 14, 9:00 AM".
Once one of them has room again, send a message, and the teammate goes on from where it stopped.
One notification tells you for every teammate that stops for the same full accounts, such as "All Claude Code accounts are full.", and, when a provider says so, when the first is back, such as "The first one is back on Dec 28, 6:00 AM."
An entry passed over for its mode says so on that line, such as "Claude Code · Work has no mode that stays within Reviewer's own".

## Same session or a handover

**Same session.**
Between two accounts of Claude, or two of Codex, TeamRun copies the session to the other account and goes on in it, so the provider keeps its own history.
It copies only the session, never a sign-in.
The session stays on the first account too, so a move back goes on in it.

The move uses a handover instead when:

- the provider is still running a background task or sub-agent in the session;
- the copy fails;
- for Claude, the session has already been compacted.

**A handover.**
A move to another provider, or one of the cases above, starts a new session whose first message is a handover of the chat.
It holds:

- the chat's first message, your original request;
- a summary of the earlier chat, when the session had compacted its context: the provider's own summary where TeamRun can read it, Claude's for example, or else a summary TeamRun asks the new account for, which costs that account one request;
- every message since that summary, or since the chat began, with long tool results cut to their start and end;
- the message being answered, always whole, and what the stopped reply wrote.

A new account's model has only so much room, so a very long chat or reply may not fit whole.
TeamRun then first shortens the older steps of the stopped reply to what was run and how it ended; its texts and its newest steps stay whole.
If that isn't enough, it leaves out the oldest messages, and the oldest part of the stopped reply last.
The handover says what was shortened or left out, and the teammate reads it from the chat when it needs it.
Only an entry with no room for the message being answered and the teammate's instructions is skipped, and the next one is tried.

A long handover makes the first turn on the new account use more of its usage, since the model reads all of it once.

**An earlier session.**
Back on a provider it used in this chat before, the teammate goes on in its session there and is told what was said since.
If that is too much, it starts a new session with a handover.
The same counts when you choose another provider yourself.

No memories are copied, either way.

## What the chat shows

The reply shows a quiet line where the teammate moved, with its time, such as:

- "6:36 PM · Monday is full, Builder goes on with Tuesday"
- "9:00 AM · Monday can be used again, Builder goes back to it", for a return from another kind of provider
- "9:00 AM · Builder goes on with Tuesday", when it moved in another chat or you chose another account
- "9:00 AM · Monday is turned off, Builder goes on with Tuesday", or "is signed out", when that account can't reply

![A reply that worked on after its account was full, with the line where it moved opened to when that account resets and how the session went on](/screenshots/sustain-moved.png)

**Show details** opens the line.
It says when the full account resets, if the provider says so, and whether the same session went on or a new one started.
If the new session was sent a handover, it also lists what the handover held and what was shortened or left out.
**Hide details** folds it again.

## Handing off to another teammate

Under Sustain's settings, **Hand off to** lists other teammates who take over when this one is out of usage.
It is empty by default, shown as "Off: no teammate takes over."; choose **Add** to add teammates in order.

It applies at the start of a turn, when the teammate is out of usage and Sustain is off, or every Sustain entry is out:

- The reply runs no turn and shows a line such as "Builder handed off to Reviewer: out of usage".
- The first teammate on the list with usage left answers the same message, under its own name, instructions and settings, and joins the chat if it isn't in it yet.
- When no teammate on the list has usage left, the reply ends with a line that begins "Builder is out of usage, and no teammate it hands off to has usage left."
  Nothing more runs until you send again.

In the teammate's [Organization chat](organization-messages.md#organization-chats) nobody takes over, since only that teammate answers there; Sustain works there as in any chat.

Each such hand-off counts toward **Teammate hand-offs** in [Settings](settings.md).
The work doesn't come back by itself: after the first teammate's usage resets, it answers only when it is asked again.

A turn that reaches its limit while it runs doesn't hand off; the teammate's next turn does.
Only a usage limit hands off: an expired sign-in or an outage shows its error.

A teammate on a provider whose limits TeamRun can't read can be on another teammate's list, but can't have a list of its own.
