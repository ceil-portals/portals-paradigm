<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# The portals paradigm

Portals lets one compute environment reach another: a browser page, a server, a phone app, a microcontroller. One side exposes actions under a name, and the other enters that name and calls them. Everything the two sides send each other is a frame. This repository contains what is essential to understand, build and extend portals: what a frame looks like, the rules that go with it, two ways to pack a frame and a way to carry it over HTTP, the test cases that a library has to pass, and skills that walk an agent, or a person, through one task step by step. It contains no code that a library runs.

The paradigm consists of the shape of a frame once it is unpacked, and the rules that go with it. How a frame is packed is up to a packager, and how it is carried is up to an ether. A program may use any packager and any ether, one that ceil.dev provides or a custom one, and two programs can communicate when they use the same ones. The two ways to pack a frame and the way to carry frames over HTTP that are described here exist so that packagers and ethers from different authors can work together.

This repository is for two kinds of reader: someone who writes a portals library in any language, so that it can communicate with the other libraries, and someone who talks to a portal directly, for example over HTTP with nothing but an HTTP client. For the second kind of reader, the skill in `skills/portals-http/SKILL.md` gives the steps, with curl.

This is CEIL Portals, version 1.

## Terminology

- A program **exposes actions under a name** so that other programs can call them.
- **A visitor** is a program that enters a name to call its actions.
- **The host** is the other side of the connection, the side that exposes the name. It can call the visitor back. Its id in the frames is the name it is exposed under.
- **A connection** joins one visitor and one host, from entering to leaving.
- **A side** is the visitor or the host of a connection.
- **A portal** is a program that sends and receives frames. It exposes actions under names, enters names that others expose, or both. When it sends, receives or reads a frame, the rules call it the sender, the receiver or the reader.
- **A medium** is what frames travel over, such as a socket, HTTP, a serial line or a radio.
- **An ether** is the code that carries frames over one medium. One link of an ether can carry many connections.
- **A link** is one channel of an ether, such as one socket or one serial line. A frame arrives on a link and is sent on a link.
- **A packager** is the code that packs a frame into what an ether carries, such as text or bytes, and unpacks what arrives. Only the packager knows what a frame looks like as data.
- **An entry** is one call or one reply that a side sends in a connection. A connection frame carries entries in its `queue`, each with its `index`.
- A side **accepts** an entry when it treats the entry as the next of the other side's entries and acts on it. Rule 8 defines which entry that is.
- An entry is **acknowledged** when a frame from the other side carries a `sync` greater than or equal to its index (rule 18).
- **An env** is the standard type of what a compute environment exposes under a name. It has a schema, and it is accessed with get, set and call. It reports `type: "env"` in its reply to `@describe`. An env may also have the action `observe`, which notifies a visitor when a value changes; an env without it replies to that call with `unknown`. The env is defined by the env libraries, not by the frames.

## Files

| File | Description |
| --- | --- |
| `frame.schema.json` | The frame as JSON Schema (draft 2020-12) |
| `describe.schema.json` | What the reserved action `@describe` returns |
| `examples.json` | The test cases: frames and `@describe` results, valid and invalid, each with a name. A valid frame also has its bytes, and `dropped` lists byte strings that are not frames |
| `examples.txt` | The frames of `examples.json` as bytes, one per line, for a library that does not read JSON. `check.mjs` generates it |
| `check.mjs` | Checks the examples, or your own frames, against the schema, and keeps `examples.txt` in sync with `examples.json` |
| `skills/` | Skills, each of which walks an agent, or a person, through one task. There is one: `portals-http/SKILL.md`, which explains how to talk to a portal over HTTP, step by step with curl |
| `v0/` | The earlier version of the frames |
| `LICENSE` | The MIT licence of the schemas, the test cases and the programs |
| `TRADEMARK.md` | When a program may state that it complies with CEIL Portals |

## The two frames

```
a connection frame         { from, to, sync, queue: [ entry, ... ] }
the connection is over     { from, to, error }

an entry that calls        { index, call, payload }
an entry that replies      { index, reply, payload }   or   { index, reply, error }
an error                   { code, message }
```

A frame with `queue` is a connection frame. It carries the sender's state: how far it has accepted the other side's entries, and its own entries that are not acknowledged yet. A frame with `error` is the ended frame, which indicates that the connection is over. No frame has both.

## The keys

| Key | Description |
| --- | --- |
| `from`, `to` | The ids of the sender and of the receiver. Together they identify the connection. An id is 1 to 36 visible ASCII characters, each from `!` (0x21) to `~` (0x7E): letters, digits and punctuation, with no space, no control character and nothing above 0x7E. Each character of an id is one byte, so an id is at most 36 bytes. A human-readable name belongs in the description that `@describe` returns, not in an id |
| `sync` | The index of the last entry of the other side that the sender has accepted, or 0 if it has accepted none |
| `queue` | The sender's entries that are not acknowledged yet, oldest first. It may be empty |
| `index` | Counts one side's entries in a connection. It is at least 1 |
| `call` | The name of the action to run |
| `reply` | The index of the call that this entry replies to |
| `payload` | A value: the input of a call, or its result. Which values are possible is up to the packager: any JSON value as text, any CBOR value as bytes. The key is omitted when there is none |
| `error` | `code` and `message`: how a call ended without a value, or why the connection is over |
| `code` | One of the five names in [The error codes](#the-error-codes) |
| `message` | A human-readable message. No reader acts on it. It may be omitted |

## How a connection begins

```
→ { from: "3a1a…", to: "sensor", sync: 0,     queue: [ { index: 1, call: "@enter" } ] }
← { from: "sensor", to: "3a1a…", sync: 1,     queue: [ { index: 40961, reply: 1 } ] }
→ { from: "3a1a…", to: "sensor", sync: 40961, queue: [ { index: 2, call: "read" } ] }
← { from: "sensor", to: "3a1a…", sync: 2,     queue: [ { index: 40962, reply: 2, payload: { celsius: 21 } } ] }
```

## The rules

Each rule states what a side is required to do; "may" marks what is optional.

### Ids

1. The host's id is the name it is exposed under, which is fixed and public. A visitor must make a new id for each connection, from an unpredictable random source, with at least 64 random bits. Only the two sides are meant to know it, and it is only as secret as the medium. Both ids must have the form given in [The keys](#the-keys).

### Beginning a connection

2. A connection begins with the visitor's frame: `sync` 0 and one entry, the call `@enter` with the index 1. Until that call is replied to, the visitor must send this frame and no other. It may give up, and then it must send the ended frame.
3. A receiver that does not know the connection treats this frame as the first frame of a connection if the frame is addressed to a name that the receiver exposes. It replies to `@enter` with a reply that carries nothing. It must pick the index of that reply at random, using at least 16 random bits, and it continues counting its entries from there. If it rejects the visitor, it responds with the ended frame and the code `denied` instead, and keeps no state.
4. The visitor accepts the reply to `@enter` whatever its index, and counts the host's entries from there. It must not read a payload in that reply. An error in that reply means that the visitor is rejected: the visitor must end the connection, and its ended frame passes that error on.
5. From then on, the host must accept entries only from a frame whose `sync` is the index of one of its own entries in this connection: not below the first index it used, and not above the last. It accepts nothing from a frame with `sync` 0, and responds with its state, so that a lost reply to `@enter` is resent. A frame with any other `sync` is not from this connection: the host responds to it with the ended frame and the code `gone`, and forgets the connection.

The connection has opened when a frame first passes the test of rule 5. Before that, the host may forget it at any time, for example when it needs to free up space. A visitor that comes back to a forgotten connection receives `gone`. To continue, it must enter again.

A host that follows rule 3 never puts an error into the reply to `@enter`; it responds with the ended frame instead. Rule 4 defines what a visitor does if it receives one anyway.

### Entries

6. `index` counts one side's entries: a visitor counts from 1, and a host from its random number.
7. A connection frame must carry the sender's entries that are not acknowledged yet, oldest first, without skipping any. It may stop before the last one. The rest follow once the first ones are acknowledged.
8. A receiver must accept an entry only if its index is one more than the index of the last entry it accepted. Any other entry is skipped: a duplicate is dropped, and an early one is resent later. So an action runs once, however many times its call arrives.
9. An entry either calls or replies, never both. A call must not carry an error. A reply carries a value, an error or neither, but never both. `null` is a value in its own right.

### Ending a connection

10. The ended frame ends the connection for the receiver, and the receiver must not respond to it, even if its error cannot be read. Leaving means sending the ended frame with the code `gone`.
11. When a receiver gets a connection frame for a connection that it does not know, and the frame is not the first frame of a connection (rule 3), it must respond with the ended frame and the code `gone` if the frame can only have been meant for it: the frame is addressed to a name that the receiver exposes, or it arrived on a link that carries frames only for the receiver. Otherwise, it must not respond. The ether reports whether a link is of that kind.
12. Numbers go up to 4,294,967,295, and every side must be able to read any number up to that limit. A side that would need a larger number must end the connection with the code `gone`. To continue, the visitor must enter again. A host can reach this limit when it replies, after the action has run.

### Handling unreadable input

13. A frame of one of the two kinds is an object whose `from` and `to` are ids, with either `queue` or `error`, but not both. Anything else must be dropped.
14. A reader tolerates three things. A key that it does not know must be ignored. A code that it does not know must be read as `failed`. A call to a reserved name that it does not know must be replied to with `unknown`.
15. Anything else that a reader cannot read, in a connection frame of a connection that it knows, ends the connection: the reader must send the ended frame with the code `failed`. An entry is read in full when it is the next one to accept. A duplicate or an early entry is skipped by its index alone. The entries before the one that cannot be read are accepted, and nothing after it is.

Rule 15 relies on one guarantee that every ether provides: a frame arrives whole or not at all.

### Obligations of each side

16. A side must assign each entry its index when the entry is created: a call when it is made, a reply when its action has ended. So a reply to an action that ended later never has a smaller index than a reply to one that ended earlier. Replies need not follow the order of their calls.
17. Every call that is accepted must be replied to once, by one entry whose `reply` is the call's index, immediately or later. A reply that refers to no pending call must be ignored.
18. An entry is acknowledged when a frame from the other side carries a `sync` greater than or equal to its index. A side that receives a frame with entries must send its `sync`, whether it accepted any of them or not: a duplicate means that its last `sync` did not arrive. A side must resend its unacknowledged entries until they are acknowledged.

### Sender identity

19. When the ether reports who sent a frame, the host remembers who began a connection. It must drop every later frame of that connection that comes from anyone else, including the ended frame, and must not respond to such frames.

## The reserved names

Names that start with `@` are reserved. An action must not be exposed under such a name.

| Name | Usage | Returns |
| --- | --- | --- |
| `@enter` | The visitor's first entry. Anywhere else, it is replied to with `failed` | Nothing |
| `@describe` | An entry to the host, like any call. A visitor replies to it with `unknown` | The host's description of what it exposes under the name: `{ id, description, type, actions }`. See `describe.schema.json` |

Neither name takes a payload, and a payload that is present is not read. A first frame that carries more entries after `@enter` still counts as the first frame of a connection, and the entries after `@enter` are not read.

Whether a call is allowed is checked first. A call that the host does not allow is replied to with `denied`, whatever its name. The one exception is the `@enter` that begins a connection: a rejected visitor gets the ended frame (rule 3).

## The error codes

| Code | As bytes | In a reply | In the ended frame |
| --- | --- | --- | --- |
| `denied` | 1 | The host does not allow this caller to call this action | The visitor is rejected |
| `unknown` | 2 | The receiver of the call has no such action | Only when a visitor passes on an error from the reply to `@enter` (rule 4) |
| `failed` | 3 | The action threw an error | Something could not be read, or there is no room for another visitor |
| `gone` | 4 | Only when an action passes it on from a call that it made | The sender left, stopped exposing the name, has run out of numbers, or does not know the connection |
| `timeout` | 5 | Only when an action passes it on from a call that it made | Only when a visitor passes on an error from the reply to `@enter` (rule 4) |

A caller whose connection ends gets `gone` for every call that was still pending, and a caller that stops waiting gets `timeout`. Both are generated on the caller's own side, by its library or by the application that uses it. In either case, the result of the call is not known.

## Why the host counts from a random number

The visitor makes the id. Without rule 3, the host would contribute nothing of its own to a connection: its side would always begin with entry 1. A frame of a connection that the host has forgotten, because the connection ended or because the host restarted, could then begin it again under the same id, and a call could run a second time.

With a random start, a `sync` from the forgotten connection does not match the new one, and the host responds with `gone` (rule 5). With 16 random bits, a late frame still matches about once in 65,000 such accidents. A host that needs better odds picks more bits.

A random start does not stop someone who has the id and can read the host's responses. Identifying the sender is still the medium's job. Rule 19 defines what a host does when the medium identifies the sender.

## The frame as text and as bytes

How a frame is packed is up to the packager, and a program may use any packager. Two ways of packing come with the paradigm, as text and as bytes, so that packagers from different authors can work together. Both ends of a link must use the same one.

**As text**, a frame is the UTF-8 bytes of the JSON that `frame.schema.json` describes. A payload is any JSON value.

**As bytes**, a frame is CBOR, in lists with a fixed order:

```
a connection frame         [0, from, to, sync, [entry, ...]]    { from, to, sync, queue }
the connection is over     [3, from, to, code, message?]        { from, to, error }

an entry that calls        [index, name, payload?]              { index, call, payload }
an entry that replies      [index, reply, code, body?]          { index, reply, payload }  or  { index, reply, error }
```

- The first item of a frame identifies the kind of frame: 0 for a connection frame, 3 for the ended frame.
- An item marked `?` is present only when there is one.
- Ids are text strings of ASCII characters, one byte each, as described in [The keys](#the-keys). Names and messages are UTF-8 text strings. Indexes (`index` and `reply`), `sync` and codes are unsigned integers up to 4,294,967,295.
- Outside a payload, a number, a length and a count are written in 1, 2, 3 or 5 bytes. CBOR's 9-byte numbers, and indefinite-length lists, maps, text strings and byte strings, are not read.
- A call's second item is a text string, and a reply's is a number. That is how the two are distinguished.
- In a reply, a code of 0 means a value, and the body is the payload. Any other code is an error, numbered as in [The error codes](#the-error-codes), and the body is the message, as a text string. A reply with code 0 and no body carries nothing, like the reply to `@enter`.
- A payload is any CBOR value, wrapped in a byte string. Each entry is wrapped in a byte string too. So every part states its length in bytes: a reader can skip one in a single step, and never reads inside a payload.
- A code above 5 is read as `failed`, and so is a code of 0, or a missing code, in the ended frame.
- Items after the ones listed here are ignored, in a frame and in an entry.
- Bytes that are not a list starting with 0 or 3, with a `from` and a `to` that are ids, are not a frame, and are dropped (rule 13). So are the single call `[1, ...]` and its answer `[2, ...]` of version 0.

The reply to `read` from the exchange in [Over HTTP](#over-http), as text:

```
{"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[{"index":40963,"reply":3,"payload":{"celsius":21}}]}
```

The same frame as bytes, 46 of them, in hex. They represent `[0, "sensor", "3a1aa6e23fe54021", 3, [<[40963, 3, 0, <{"celsius": 21}>]>]]`, where `<…>` is a value wrapped in a byte string:

```
85006673656e736f7270336131616136653233666535343032310381518419a00303004aa16763656c7369757315

85                                    a list of 5 items: the frame
00                                    0: a connection frame
66 73656e736f72                       text of 6 bytes: "sensor", the from
70 33613161613665323366653534303231   text of 16 bytes: "3a1aa6e23fe54021", the to
03                                    3: the sync
81                                    a list of 1 item: the queue
51                                    a byte string of 17 bytes: the entry, wrapped
  84                                  a list of 4 items: the entry
  19 a003                             40963: the index
  03                                  3: the reply, a number, so the entry replies
  00                                  0: the code, a value
  4a                                  a byte string of 10 bytes: the payload, wrapped
    a1 67 63656c73697573 15           a map of 1 pair: text of 7 bytes, "celsius", and 21
```

## What never changes

Three things hold for this version of the frames and for every later version:

- As bytes, every frame of every version is a list whose first item is an unsigned integer that identifies the kind of frame. The numbers 0 and 3 are reserved for version 1, and 1 and 2 for the earlier version. A later version must use new numbers.
- As text, a key identifies the kind of frame. The keys `queue` and `error` are reserved for version 1. A later version identifies its frames with keys that version 1 does not know, so a version 1 reader drops them (rule 13), just as it drops a list that starts with a number that it does not know.
- The numbers and the keys of version 1 never change their meaning. A reader drops what it does not know (rule 13).

## Over HTTP

How frames are carried is up to the ether, and a program may use any ether. This section defines the way to carry frames over HTTP that comes with the paradigm, so that a client with nothing but HTTP can reach a portal.

A portal reached over HTTP has one address. A request carries one frame to it, and the response carries at most one frame back. To the portal, each request is a link that carries frames only for it. So the portal always responds with the ended frame and `gone` to a connection frame for a connection that it does not know, and that is not the first frame of a connection (rule 11).

- **The request**: the client sends a `POST` to that address. The body is one frame as JSON text, with `Content-Type: application/json`, and with `Authorization: Bearer <token>` if the portal requires a token.
- **`200`**: the body is one frame, or empty if the portal has nothing to send at the moment. The portal may hold a request open for a while before it responds with an empty body (long polling). A client treats any other `2xx` status the same way. A request that carried the ended frame gets an immediate response with an empty body.
- **`401`, `403` or `404`**: the portal rejects this client. Any further request gets the same response, so the client must stop sending requests.
- **Any status that is not `2xx`, `401`, `403` or `404`, or no response**: the request failed. The client resends the same frame after a delay.

A client that only makes requests cannot be reached: a frame reaches it only as the body of a response. So, to receive more, it polls again with its newest frame. That is safe: the portal skips the entries that it has already accepted, by their index (rule 8), and resends its unacknowledged entries (rule 18). A client that wants to receive the portal's frames as soon as the portal has something to send keeps one such request open for each connection. It sends the ended frame once, and resends it only while that request fails. When a response carries the ended frame, the client stops polling for that connection (rule 10).

An example exchange, between a host that exposes `sensor` and a visitor whose id is `3a1aa6e23fe54021`:

1. The visitor enters (rule 2). The host admits the visitor, and counts from 40961 (rules 3, 4).
2. The visitor calls `@describe`. Its `sync`, 40961, acknowledges the reply to `@enter` and passes the test of rule 5, so the connection has opened.
3. It calls `read`, and the reply carries the temperature.
4. It acknowledges that reply, with nothing new to send (rule 18). The host responds with its state. No rule requires that here, and an empty body would work as well.
5. It leaves (rule 10). No frame comes back, so the body is empty.

Each request body (`→`) is followed by the body of its response (`←`):

```
1 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":0,"queue":[{"index":1,"call":"@enter"}]}
  ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":1,"queue":[{"index":40961,"reply":1}]}
2 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40961,"queue":[{"index":2,"call":"@describe"}]}
  ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":2,"queue":[{"index":40962,"reply":2,"payload":{"id":"sensor","description":"A temperature sensor","actions":{"read":{"description":"The temperature now.","output":{"celsius":"number"}}}}}]}
3 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40962,"queue":[{"index":3,"call":"read"}]}
  ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[{"index":40963,"reply":3,"payload":{"celsius":21}}]}
4 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40963,"queue":[]}
  ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[]}
5 → {"from":"3a1aa6e23fe54021","to":"sensor","error":{"code":"gone","message":"left"}}
  ← (empty)
```

If the response of step 1 is lost, the same request, resent, gets the same response (rule 5). If the frame of step 4 is resent, it gets an empty body, because the host has nothing new to send.

If an action does not end immediately, the response to its call only acknowledges the call: `{"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[]}`. The reply comes in a later response.

## Out of scope

- **How another ether carries a frame**: over a socket, a serial line or a radio, and how one frame is separated from the next. Each ether decides that, and provides the guarantee that rule 15 relies on.
- **How a payload packed one way is converted into another**, which a relay between two links with different packagers needs.
- **What an action takes and returns.** The host describes that itself, in its reply to `@describe`, in whatever form it chooses.
- **Tokens.** Which token a portal accepts over HTTP, and how a client gets one, is up to the portal.
- **Finding a name**: how a visitor learns the name to enter, and, over HTTP, the address of its portal.
- **Types of what is exposed**, such as the env (see [Terminology](#terminology)), are agreements above the frames, not frames. The host states the type in its reply to `@describe`.
- **Entering again after `gone`.** A library does not do it automatically. The application that uses the library decides.
- **Sizes and times**: how large a frame may be, how often a side resends its entries (rule 18), how long a portal holds a request over HTTP, and how long a client waits before it polls again. Each library, or each portal, sets them.
- **When a quiet connection is forgotten, and how many connections a portal holds.** Each library sets that. One case requires it: a late copy of a first frame begins a connection that never opens. If the host's reply arrives on a link that carries frames only for the portal that receives it, that portal responds with `gone`, and the host drops the connection. On a shared medium, only the host forgetting the connection clears it.

## Testing

With Node 22 or later:

```sh
node check.mjs                 # the examples, and examples.txt in sync with them
node check.mjs --write         # the same, after writing examples.txt from examples.json
node check.mjs frames.jsonl    # your own frames, one per line
```

It prints each check and ends with PASS or FAIL. It has no dependencies. The schemas are plain JSON Schema, so any validator can read them. It checks the shape of a frame, not whether a library follows the rules.

A library is expected to pass the test cases in its own tests: it accepts each valid frame, and accepts nothing from an invalid one. A library with a packager for the paradigm's bytes also writes each valid frame as exactly its bytes, reads those bytes back to the same frame, and drops each byte string in `dropped`. Most of those are the first frame of a connection, `[0, "a1", "sensor", 0, [<[1, "@enter"]>]]`, with one thing changed. A library that does not read JSON finds the bytes in `examples.txt`, whose header describes its format.

## Licence

The text, every `.md` file in this repository, is under the Creative Commons Attribution 4.0 licence (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/. The schemas, the test cases and the programs are under the MIT licence, Copyright (c) 2026 ceil.dev: see `LICENSE`.

Neither licence grants the right to use the name CEIL Portals, a trademark of ceil.dev: [`TRADEMARK.md`](TRADEMARK.md) explains when a program may state that it complies with CEIL Portals.
