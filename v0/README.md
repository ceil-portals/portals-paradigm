<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# What portals recognised: version 0

The earlier version of the frames. Version 1, in the folder above, replaces it. This folder keeps it for programs that still speak it.

## Files

| File | What it is |
| --- | --- |
| `frame.schema.json` | The frame as JSON Schema (draft 2020-12) |
| `examples.json` | Frames that are right and frames that are wrong, each with a name |

## The five frames

```
a conversation frame       { from, to, sync, queue: [ entry, ... ] }
the conversation ended     { from, to, error }
leaving                    { from, to, call: "@leave" }
a single call              { to, call, payload }
its answer                 { from, payload }   or   { from, error }

an entry that calls        { index, call, payload }
an entry that replies      { index, reply, payload }   or   { index, reply, error }
an error                   { code, message }
```

Which keys a frame has says which kind it is, read in this order:

1. `queue`: a conversation frame.
2. `from`, `to` and `error`: the conversation ended.
3. `from`, `to` and `call: "@leave"`: leaving.
4. `to` and `call`, without `from`: a single call.
5. `from` alone: the answer to a single call.

## The keys

| Key | What it is |
| --- | --- |
| `from`, `to` | Ids, as text. An exposed env has a fixed public id. A visitor's id is handed out by `@enter` |
| `sync` | The index of the last entry of the other side that the sender has taken. 0 when it has taken none |
| `queue` | The sender's entries that are not confirmed yet, oldest first. It may be empty |
| `index` | Counts one side's entries of a conversation, from 1 |
| `call` | The name of the action to run |
| `reply` | The index of the call that this entry answers |
| `payload` | Any JSON value: what a call brings, or what it came to. The key is left out when there is none |
| `error` | `code` and `message`: how a call ended without a value, or why a conversation ended |

## The rules

1. A visitor gets its id from the single call `@enter`. Only the two ends know it.
2. Every conversation frame carries all of the sender's entries that are not confirmed yet.
3. A receiver takes an entry only when its index is one more than the last one it took. Any other entry is skipped: a repeat is dropped, and one that is early comes again. So an action runs once, however often its call arrives.
4. An entry calls or replies, never both. A reply and an answer carry a value, an error or neither, never both.
5. A single call is answered on the link it came in on, and nothing is remembered about it. Its answer names only the env, so answers are matched to calls by their order.
6. A conversation frame for a conversation that the receiver does not know is answered with the ended frame, when it is addressed to an env that the receiver exposes. Otherwise nothing answers it.
7. The ended frame and leaving end the conversation for the receiver. Nothing answers them.
8. A key that the reader does not know is ignored.

## The reserved names

Names that start with `@` are reserved. An env cannot have an action with such a name.

| Name | Where | What it answers |
| --- | --- | --- |
| `@enter` | A single call | `{ id }`: the id that the visitor names itself by from then on. In the schema: `#/$defs/entered` |
| `@describe` | A single call, or an entry | What the env says about itself: `{ id, description, schema }`, where `schema` lists its actions by name. In the schema: `#/$defs/about` |
| `@leave` | The leaving frame only | Nothing |

## The error codes

| Code | What it means |
| --- | --- |
| `denied` | The env does not allow this caller this action |
| `unknown` | The env has no such action |
| `failed` | The action threw, or the call cannot be done |
| `gone` | The conversation is over. What the call came to is not known |
| `timeout` | No answer came in time. What the call came to is not known |

## What is not here

- **How a frame travels.** Each ether packs a frame in its own way, as JSON text or as bytes. Packed as bytes, leaving arrives as the ended frame with the message `left`, and an error may arrive without a message.
- **What an action takes and gives.** The env says that itself, in its answer to `@describe`.
- **Agreements between envs**, such as a store. They are types of env, not frames.

## What version 1 changes

| | Version 0 | Version 1 |
| --- | --- | --- |
| Kinds of frame | 5 | 2 |
| Keys at the top of a frame | 7 | 5: no `call`, no `payload` |
| Entering | A single call. The env hands out the visitor's id | The visitor's first entry. The visitor makes the id, and the env counts from a random number |
| A call outside a conversation | Yes | No |
| Leaving | A frame of its own | The ended frame |
| What a queue carries | All that is not confirmed | From the oldest on. It may stop before the last |
| A conversation the receiver does not know | Answered when the frame is addressed to an env it exposes | Answered when the frame can only have been meant for it |
| What cannot be read | Not stated | Stated, in three rules |
| Sizes | Not stated | Numbers to 4,294,967,295, ids of 1 to 36 characters, names not empty |
| What `@describe` answers | The key `schema`, inside the frame's schema | The key `actions`, in a schema of its own |

Version 1 gives three things up:

- A call without entering. To ask `@describe`, or to call one action once, a visitor enters, calls and leaves: five frames where version 0 has two.
- The env choosing the visitor's id.
- Small numbers on the env's side. Packed as bytes, its `index` and the visitor's `sync` take 3 bytes where they mostly took 1.

## Check it

With the check in the folder above, and Node 22 or later:

```sh
node ../check.mjs v0                 # the examples
node ../check.mjs v0 frames.jsonl    # frames of your own, one per line
```
