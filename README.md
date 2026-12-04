<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# What portals recognise

Portals lets one program call the named actions of another. Everything the two sides say to each other is a frame. This repository holds what is essential for understanding portals, for building them and for extending them: what a frame looks like, the rules that go with it, two ways to pack a frame and a way to carry it over HTTP, the cases that a library is held to, and skills that take an agent, or a person, through one task step by step. It holds no code that a library runs.

The paradigm is the shape of a frame once it is unpacked, and the rules that go with it. How a frame is packed is a packager's business, and how it is carried is an ether's: a program is free to use any packager and any ether, one that ceil.dev provides or one of its own, and two programs talk when they use the same ones. The two ways of packing and the way over HTTP that stand here are there so that packagers and ethers by different makers can meet.

It is for two kinds of reader: one who writes a portals library in any language, so that it can speak with the others, and one who talks to a portal directly, for example over HTTP with nothing but an HTTP client. For the second, the skill in `skills/portals-http/SKILL.md` gives the steps, with curl.

This is CEIL Portals, version 1.

## Words

- A program **exposes actions under a name**, for other programs to call.
- **A visitor** is a program that enters a name to call its actions.
- **The host** is the other side of the connection: the side that exposes. It can call the visitor back. Its id in the frames is the name it is exposed under.
- **A connection** joins one visitor and one host, from entering to leaving.
- **A side** is the visitor or the host of a connection.
- **A portal** is a program that sends and receives frames. It exposes actions under names, enters the names of others, or both. As it sends, receives or reads a frame, the rules call it the sender, the receiver or the reader.
- **A medium** is what frames travel over: a socket, HTTP, a serial line, a radio.
- **An ether** is the code that carries frames over one medium. One link of an ether can carry many connections.
- **A link** is one channel of an ether, such as one socket or one serial line. A frame arrives on a link and is sent on a link.
- **A packager** is the code that packs a frame into what an ether carries, such as text or bytes, and unpacks what arrived. It alone knows what a frame is as data.
- **An entry** is one call or one reply that a side sends in a connection. A connection frame carries entries in its `queue`, each with its `index`.
- A side **takes** an entry when it accepts it as the next of the other side's entries and acts on it. Rule 8 says which entry that is.
- An entry is **confirmed** when a frame from the other side carries a `sync` at or above its index (rule 18).
- **An env** is the standard type of what is exposed: it has a schema, and it is read with get, set and call. It says `type: "env"` in what it answers to `@describe`. An env may also have the action `observe`, which tells a visitor when a value changes; an env without it answers `unknown` to that call. The env libraries keep it, not the frames.

## Files

| File | What it is |
| --- | --- |
| `frame.schema.json` | The frame as JSON Schema (draft 2020-12) |
| `describe.schema.json` | What the reserved action `@describe` answers |
| `examples.json` | The cases: frames and `@describe` answers, right and wrong, each with a name. A right frame has its bytes too, and `dropped` lists bytes that are not a frame |
| `examples.txt` | The frames of `examples.json` as bytes, a line each, for a library that reads no JSON. `check.mjs` makes it |
| `check.mjs` | Checks the examples, or frames of your own, against the schema, and keeps `examples.txt` in step with `examples.json` |
| `skills/` | Skills: each takes an agent, or a person, through one task. One for now: `portals-http/SKILL.md`, how to talk to a portal over HTTP, step by step with curl |
| `v0/` | The earlier version of the frames |
| `LICENSE` | The MIT licence of the schemas, the cases and the programs |
| `TRADEMARK.md` | When a program may say it complies with CEIL Portals |

## The two frames

```
a connection frame         { from, to, sync, queue: [ entry, ... ] }
the connection is over     { from, to, error }

an entry that calls        { index, call, payload }
an entry that replies      { index, reply, payload }   or   { index, reply, error }
an error                   { code, message }
```

A frame with `queue` is a connection frame. It says where the sender stands: how far it has taken the other side's entries, and its own entries that are not confirmed yet. A frame with `error` is the ended frame: it says that the connection is over. No frame has both.

## The keys

| Key | What it is |
| --- | --- |
| `from`, `to` | The ids of the sender and of the receiver. The two name the connection. An id is 1 to 36 visible ASCII characters, each from `!` (0x21) to `~` (0x7E): letters, digits and punctuation, with no space, no control character and nothing above 0x7E. A character of an id is one byte, so an id is at most 36 bytes. A name for people belongs in the description that `@describe` answers, not in an id |
| `sync` | The index of the last entry of the other side that the sender has taken. 0 when it has taken none |
| `queue` | The sender's entries that are not confirmed yet, from the oldest on. It may be empty |
| `index` | Counts one side's entries of a connection. It is 1 or more |
| `call` | The name of the action to run |
| `reply` | The index of the call that this entry answers |
| `payload` | A value: what a call brings, or what it came to. Which values it can be is the packager's business: any JSON value as text, any CBOR value as bytes. The key is left out when there is none |
| `error` | `code` and `message`: how a call ended without a value, or why the connection is over |
| `code` | One of the five names in "The error codes" |
| `message` | Text for people. No reader acts on it. It may be left out |

## How a connection begins

```
→ { from: "3a1a…", to: "sensor", sync: 0,     queue: [ { index: 1, call: "@enter" } ] }
← { from: "sensor", to: "3a1a…", sync: 1,     queue: [ { index: 40961, reply: 1 } ] }
→ { from: "3a1a…", to: "sensor", sync: 40961, queue: [ { index: 2, call: "read" } ] }
← { from: "sensor", to: "3a1a…", sync: 2,     queue: [ { index: 40962, reply: 2, payload: { celsius: 21 } } ] }
```

## The rules

### Ids

1. The host's id is the name it is exposed under: fixed and public. A visitor makes a new id for each connection, from a real random source: 64 random bits or more. Only the two sides are meant to know it, and it is only as secret as the medium. Each is an id, of the form that "The keys" gives.

### The beginning

2. A connection begins with the visitor's frame: `sync` 0 and one entry, the call `@enter` with the index 1. Until that call is replied to, the visitor sends this frame and nothing else. It may give up, and then it sends the ended frame.
3. A receiver that does not know the connection takes this frame as a beginning, when it is addressed to a name that it exposes. It replies to `@enter` with a reply that carries nothing, in an entry whose index it picks at random: 16 random bits or more. It counts its entries on from there. When it does not let the visitor in, it answers with the ended frame and the code `denied`, and remembers nothing.
4. The visitor takes the reply to `@enter` whatever its index, and counts the host's entries on from there. It does not read a payload in that reply. An error in that reply means that it is not let in: the visitor ends the connection, and its ended frame passes that error on.
5. From then on the host takes entries only from a frame whose `sync` is the index of an entry of its own in this connection: not below the first index it used, and not above the last. From a frame with `sync` 0 it takes nothing, and it answers with where it stands, so that a lost reply to `@enter` comes again. A frame with any other `sync` is not from this connection: the host answers it with the ended frame and the code `gone`, and forgets the connection.

The connection has opened when a frame first passes the test of rule 5. Before that the host may forget it at any time, for example when it needs the room. A visitor that comes back to a forgotten connection is answered `gone`. To go on, it enters again.

A host that follows rule 3 never puts an error into the reply to `@enter`: it answers with the ended frame. Rule 4 says what a visitor does if it meets one all the same.

### Entries

6. `index` counts one side's entries: a visitor from 1, a host from its random number.
7. A connection frame carries the sender's entries that are not confirmed yet, from the oldest on, without skipping one. It may stop before the last. The rest follow when the first are confirmed.
8. A receiver takes an entry only when its index is one more than the last one it took. Any other entry is skipped: a repeat is dropped, and one that is early comes again. So an action runs once, however often its call arrives.
9. An entry calls or replies, never both. A call carries no error. A reply carries a value, an error or neither, never both. `null` is a value of its own.

### The end

10. The ended frame ends the connection for the receiver, and nothing answers it, even when its error cannot be read. Leaving is the ended frame with the code `gone`.
11. A connection frame for a connection that the receiver does not know, and that is not a beginning (rule 3), is answered with the ended frame and the code `gone`, when it can only have been meant for the receiver: it is addressed to a name that the receiver exposes, or it came in on a link that carries frames for the receiver alone. Otherwise nothing answers it. Whether a link is of that kind is a fact that the ether gives.
12. Numbers go up to 4,294,967,295, and every side reads any number up to there. A side that would need a larger one ends the connection with the code `gone`. To go on, the visitor enters again. A host may meet this at a reply, after the action has run.

### What a reader does with what it cannot read

13. A frame of one of the two kinds is an object whose `from` and `to` are ids, with `queue` or with `error`, not with both. Anything else is dropped.
14. A reader lets three things through. A key that it does not know is ignored. A code that it does not know is read as `failed`. A call to a reserved name that it does not know is replied to with `unknown`.
15. Anything else that a reader cannot read, in a connection frame of a connection that it knows, ends the connection: the ended frame with the code `failed`. An entry is read in full when it is the next one to take. A repeat and an early entry are skipped by their index alone. The entries before the one that cannot be read are taken, and nothing after it.

Rule 15 leans on one promise of every ether: a frame arrives whole or not at all.

### What each side owes the other

16. A side gives each entry its index when the entry comes to be: a call when it is made, a reply when its action has ended. So a reply to an action that ended later never has a smaller index than a reply to one that ended earlier. Replies need not follow the order of their calls.
17. Every call that is taken is replied to once, by one entry whose `reply` is the call's index, now or later. A reply that names no waiting call is ignored.
18. An entry is confirmed when a frame from the other side carries a `sync` at or above its index. A side that receives a frame with entries says its `sync`, whether it took any of them or not: a repeat means that its last `sync` was not heard. A side sends its entries that are not confirmed again until they are.

### Who sent a frame

19. When the ether says who sent a frame, the host remembers who began a connection. It drops every later frame of that connection that comes from anybody else, the ended frame too, and answers nothing.

## The reserved names

Names that start with `@` are reserved. No action is exposed under such a name.

| Name | Where | What it answers |
| --- | --- | --- |
| `@enter` | The visitor's first entry. Anywhere else it is replied to with `failed` | Nothing |
| `@describe` | An entry to the host, like any call. A visitor replies to it with `unknown` | What the host says about what it exposes under the name: `{ id, description, type, actions }`. See `describe.schema.json` |

Neither name takes a payload: one that is there is not read. A first frame that carries more entries after `@enter` is still a beginning, and the entries after it are not read.

Whether a call is allowed is asked first. A call that the host does not allow is replied to with `denied`, whatever its name. The one exception is the `@enter` that begins a connection: a visitor that is not let in gets the ended frame (rule 3).

## The error codes

| Code | As bytes | In a reply | In the ended frame |
| --- | --- | --- | --- |
| `denied` | 1 | The host does not allow this caller this action | The visitor is not let in |
| `unknown` | 2 | The receiver of the call has no such action | Only when a visitor passes on an error from the reply to `@enter` (rule 4) |
| `failed` | 3 | The action threw | Something could not be read, or there is no room for one more visitor |
| `gone` | 4 | Only when an action passes it on from a call of its own | The sender left, stopped exposing the name, has no number left, or does not know the connection |
| `timeout` | 5 | Only when an action passes it on from a call of its own | Only when a visitor passes on an error from the reply to `@enter` (rule 4) |

A caller whose connection ends gets `gone` for every call that was still waiting, and a caller that stops waiting gets `timeout`. Both are made on the caller's own side, by its library or by the program that uses it. What the call came to is not known in either case.

## Why the host counts from a random number

The visitor makes the id. Without rule 3 the host would put nothing of its own into a connection: its side would always begin with entry 1. A frame of a connection that the host has forgotten, because it ended or because the host restarted, could then begin it again under the same id, and a call could run a second time.

With a random start, a `sync` from the forgotten connection does not fit the new one, and rule 5 answers `gone`. With 16 random bits a late frame still fits about once in 65,000 such accidents. A host that needs better picks more bits.

It does not stop somebody who holds the id and can read the host's answers. Who is speaking stays the medium's business. Rule 19 says what a host does when the medium tells it who is speaking.

## The frame as text and as bytes

How a frame is packed is a packager's business, and a program is free to use any. Two ways of packing come with the paradigm, so that packagers by different makers can meet: as text and as bytes. Both ends of a link use the same one.

**As text**, a frame is the UTF-8 bytes of the JSON that `frame.schema.json` describes. A payload is any JSON value.

**As bytes**, a frame is CBOR, in lists with a fixed order:

```
a connection frame         [0, from, to, sync, [entry, ...]]    { from, to, sync, queue }
the connection is over     [3, from, to, code, message?]        { from, to, error }

an entry that calls        [index, name, payload?]              { index, call, payload }
an entry that replies      [index, reply, code, body?]          { index, reply, payload }  or  { index, reply, error }
```

- The first item of a frame says which frame it is: 0 a connection frame, 3 the ended frame.
- An item marked `?` is there only when there is one.
- Ids are text of ASCII characters, one byte each, as "The keys" says. Names and messages are text, in UTF-8. Indexes (`index` and `reply`), `sync` and codes are whole numbers up to 4,294,967,295.
- Outside a payload, a number, a length and a count are written in 1, 2, 3 or 5 bytes. CBOR's 9-byte numbers, and lists, maps, texts and byte strings that do not state their length, are not read.
- A call's second item is text, and a reply's is a number. That is how the two are told apart.
- In a reply, a code of 0 is a value, and its body is the payload. Any other code is an error, with the numbers of "The error codes", and its body is the message, as text. A reply with code 0 and no body carries nothing, like the reply to `@enter`.
- A payload is any CBOR value, wrapped as a byte string. Each entry is wrapped as a byte string too. So every part states its length in bytes: a reader steps over one in a single jump, and never reads into a payload.
- A code above 5 is read as `failed`, and so is a code of 0, or none, in the ended frame.
- Items after the ones named here are ignored, in a frame and in an entry.
- Bytes that are not a list starting with 0 or 3, with a `from` and a `to` that are ids, are not a frame, and are dropped (rule 13). So are the single call `[1, ...]` and its answer `[2, ...]` of version 0.

The reply to `read` from the exchange in "Over HTTP", as text:

```
{"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[{"index":40963,"reply":3,"payload":{"celsius":21}}]}
```

The same frame as bytes, 46 of them, in hex. They read `[0, "sensor", "3a1aa6e23fe54021", 3, [<[40963, 3, 0, <{"celsius": 21}>]>]]`, where `<…>` is a value wrapped as a byte string:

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

Three things hold for this version of the frames and for every later one:

- As bytes, every frame of every version is a list whose first item is a whole number that says which frame it is. Version 1 owns 0 and 3. The earlier version owns 1 and 2. A later version takes new numbers.
- As text, a key says which frame it is. Version 1 owns `queue` and `error`. A later version says its frames with keys that version 1 does not know, so a version 1 reader drops them (rule 13), exactly as it drops a list that opens with a number that it does not know.
- The numbers and the keys of version 1 never change their meaning. A reader drops what it does not know (rule 13).

## Over HTTP

How frames are carried is an ether's business, and a program is free to use any. This is the way over HTTP that comes with the paradigm, so that a client with nothing but HTTP can reach a portal.

A portal reached over HTTP has one address. A request carries one frame to it, and its response at most one frame back. To the portal, each request is a link that carries frames for it alone. So a connection frame for a connection that it does not know, and that is not a beginning, is always answered with the ended frame and `gone` (rule 11).

- **The request**: `POST` to that address. The body is one frame as JSON text, with `Content-Type: application/json`, and with `Authorization: Bearer <token>` when the portal requires a token.
- **`200`**: the body is one frame, or empty when the portal has nothing to say for now. The portal may hold a request open for a while before it answers with an empty body. A client takes any other `2xx` status the same way. A request that brought the ended frame is answered at once, with an empty body.
- **`401`, `403` or `404`**: the portal will not have this client. Asking again gets the same answer, so the client does not ask again.
- **Any status that is not `2xx`, `401`, `403` or `404`, or no response**: a failure. The client sends the same frame again after a wait.

A client that only makes requests cannot be reached: a frame comes to it only as the body of a response. So, to hear more, it asks again with its newest frame. That is safe: the portal skips the entries it took already by their index (rule 8), and sends its entries that are not confirmed again (rule 18). A client that wants to hear the portal as soon as it has something to say keeps one such request open for each connection. It sends the ended frame once, and again only while that request fails. When a response brings the ended frame, the client stops asking for that connection (rule 10).

One exchange, with a host that exposes `sensor` and a visitor whose id is `3a1aa6e23fe54021`:

1. The visitor enters (rule 2). The host lets it in, and counts from 40961 (rules 3, 4).
2. The visitor calls `@describe`. Its `sync`, 40961, confirms the reply to `@enter` and passes the test of rule 5: the connection has opened.
3. It calls `read`, and the reply brings the temperature.
4. It confirms that reply, with nothing new to send (rule 18). The host says where it stands. No rule asks it to here, and an empty body would do as well.
5. It leaves (rule 10). Nothing answers, so the body is empty.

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

When the response of step 1 is lost, the same request gets the same response again (rule 5). The frame of step 4, sent again, gets an empty body: the host has nothing new to say.

When an action does not end at once, the response to its call only confirms it: `{"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[]}`. The reply comes in a later response.

## What is not here

- **How another ether carries a frame**: over a socket, a serial line or a radio, and how one frame is told from the next. Each ether decides that, and keeps the promise under rule 15.
- **How a payload packed one way is turned into another**, which a relay between two links with different packagers needs.
- **What an action takes and gives.** The host says that itself, in its answer to `@describe`, in whatever form it chooses.
- **Tokens.** Which token a portal takes over HTTP, and how a client gets one, is the portal's own business.
- **Finding a name**: how a visitor learns the name to enter, and over HTTP the address of its portal.
- **Types of what is exposed**, such as the env (see "Words"), are agreements above the frames, not frames. The host names the type in what it answers to `@describe`.
- **Entering again after `gone`.** A library does not do it by itself. The program that uses it decides.
- **Sizes and times**: how large a frame may be, how often a side sends its entries again (rule 18), how long a portal holds a request over HTTP, and how long a client waits before it asks again. Each library, or each portal, sets them.
- **When a quiet connection is forgotten, and how many a portal holds.** Each library sets that. One case needs it: a late copy of a first frame begins a connection that never opens. On a link of its own, the portal that gets the host's reply answers `gone`, and the host drops it. On a shared medium only the host forgetting it clears it.

## Check it

With Node 22 or later:

```sh
node check.mjs                 # the examples, and examples.txt in step with them
node check.mjs --write         # the same, after writing examples.txt from examples.json
node check.mjs frames.jsonl    # frames of your own, one per line
```

It prints its checks and ends with PASS or FAIL. It has no dependencies. The schemas are plain JSON Schema, so any validator reads them. It checks the shape of a frame, not that a library follows the rules.

A library holds itself to the cases in its own tests: it takes each valid frame and takes nothing from an invalid one. One with a packager for the paradigm's bytes also writes each valid frame as exactly its bytes, reads them back to the same frame, and drops each byte string of `dropped`. Most of those are the first frame of a connection, `[0, "a1", "sensor", 0, [<[1, "@enter"]>]]`, with one thing changed. A library that reads no JSON finds the bytes in `examples.txt`, which says at its top how it is written.

## Licence

The text, every `.md` file here, is under the Creative Commons Attribution 4.0 licence (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/. The schemas, the cases and the programs are under the MIT licence, Copyright (c) 2026 ceil.dev: see `LICENSE`.

Neither licence gives the name CEIL Portals, a trademark of ceil.dev: [`TRADEMARK.md`](TRADEMARK.md) says when a program may say it complies with CEIL Portals.
