<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# The portals paradigm: version 0

This is the earlier version of the frames. Version 1, in the parent folder, replaces it. This folder keeps it for programs that still speak it.

## Files

| File | Description |
| --- | --- |
| `frame.schema.json` | The frame as JSON Schema (draft 2020-12) |
| `examples.json` | Valid and invalid frames, each with a name |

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

The keys of a frame identify its kind, checked in this order:

1. `queue`: a conversation frame.
2. `from`, `to` and `error`: the conversation ended.
3. `from`, `to` and `call: "@leave"`: leaving.
4. `to` and `call`, without `from`: a single call.
5. `from` alone: the answer to a single call.

## The keys

| Key | Description |
| --- | --- |
| `from`, `to` | Ids, as strings. An exposed env has a fixed public id. A visitor's id is assigned by `@enter` |
| `sync` | The index of the last entry of the other side that the sender has accepted, or 0 if it has accepted none |
| `queue` | The sender's entries that are not acknowledged yet, oldest first. It may be empty |
| `index` | Counts one side's entries in a conversation, from 1 |
| `call` | The name of the action to run |
| `reply` | The index of the call that this entry replies to |
| `payload` | Any JSON value: the input of a call, or its result. The key is omitted when there is none |
| `error` | `code` and `message`: how a call ended without a value, or why a conversation ended |

## The rules

1. A visitor gets its id from the single call `@enter`. Only the two sides know it.
2. Every conversation frame carries all of the sender's entries that are not acknowledged yet.
3. A receiver accepts an entry only if its index is one more than the index of the last entry it accepted. Any other entry is skipped: a duplicate is dropped, and an early one is resent later. So an action runs once, however many times its call arrives.
4. An entry calls or replies, never both. A reply and an answer carry a value, an error or neither, never both.
5. A single call is answered on the link it arrived on, and nothing is remembered about it. Its answer names only the env, so answers are matched to calls by their order.
6. The receiver responds with the ended frame to a conversation frame for a conversation that it does not know, if the frame is addressed to an env that the receiver exposes. Otherwise, nothing responds to it.
7. The ended frame and leaving end the conversation for the receiver. Nothing responds to them.
8. A key that the reader does not know is ignored.

## The reserved names

Names that start with `@` are reserved. An env cannot have an action with such a name.

| Name | Usage | Returns |
| --- | --- | --- |
| `@enter` | A single call | `{ id }`: the id that the visitor identifies itself by from then on. In the schema: `#/$defs/entered` |
| `@describe` | A single call, or an entry | The env's description of itself: `{ id, description, schema }`, where `schema` lists its actions by name. In the schema: `#/$defs/about` |
| `@leave` | The leaving frame only | Nothing |

## The error codes

| Code | Meaning |
| --- | --- |
| `denied` | The env does not allow this caller to call this action |
| `unknown` | The env has no such action |
| `failed` | The action threw an error, or the call cannot be carried out |
| `gone` | The conversation is over. The result of the call is not known |
| `timeout` | No reply or answer came in time. The result of the call is not known |

## Out of scope

- **How a frame travels.** Each ether packs a frame in its own way, as JSON text or as bytes. Packed as bytes, leaving arrives as the ended frame with the message `left`, and an error may arrive without a message.
- **What an action takes and returns.** The env describes that itself, in what `@describe` returns.
- **Agreements between envs**, such as a store. They are types of env, not frames.

## What version 1 changes

| | Version 0 | Version 1 |
| --- | --- | --- |
| Kinds of frame | 5 | 2 |
| Keys at the top of a frame | 7 | 5: no `call`, no `payload` |
| Entering | A single call. The env assigns the visitor's id | The visitor's first entry. The visitor makes the id, and the host counts from a random number |
| A call outside a conversation | Yes | No |
| Leaving | A separate frame | The ended frame |
| What a queue carries | Every entry that is not acknowledged | Oldest first. It may stop before the last one |
| A conversation the receiver does not know | The receiver responds when the frame is addressed to an env it exposes | The receiver responds when the frame can only have been meant for it |
| What cannot be read | Not stated | Stated, in three rules |
| Sizes | Not stated | Numbers up to 4,294,967,295, ids of 1 to 36 characters, names not empty |
| What `@describe` returns | The key `schema`, inside the frame's schema | The key `actions`, in a separate schema |

Version 1 gives up three things:

- A call without entering. To call `@describe`, or to call one action once, a visitor enters, calls and leaves: five frames where version 0 has two.
- The env choosing the visitor's id.
- Small numbers on the host's side. Packed as bytes, its `index` and the visitor's `sync` take 3 bytes where they mostly took 1.

## Testing

With the check script in the parent folder, and Node 22 or later:

```sh
node ../check.mjs v0                 # the examples
node ../check.mjs v0 frames.jsonl    # your own frames, one per line
```
