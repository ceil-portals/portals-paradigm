<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# The portals paradigm

Portals lets one compute environment reach another: a browser page, a server, a phone app, a microcontroller. One side exposes actions under a name, and the other enters that name and calls them. Everything the two sides send each other is a frame. This repository contains what is essential to understand, build and extend portals: what a frame looks like, the rules that go with it, two ways to pack a frame and a way to carry it over HTTP, the test cases that a library has to pass, and skills that walk an agent, or a person, through one task step by step. It contains no code that a library runs.

The paradigm consists of the shape of a frame once it is unpacked, and the rules that go with it. How a frame is packed is up to a packager, and how it is carried is up to an ether. A program may use any packager and any ether, one that ceil.dev provides or a custom one, and two programs can communicate when they use the same ones. The two ways to pack a frame and the way to carry frames over HTTP that are described here exist so that packagers and ethers from different authors can work together.

This repository is for two kinds of reader: someone who writes a portals library in any language, so that it can communicate with the other libraries, and someone who opens a portal directly, for example over HTTP with nothing but an HTTP client. For the second kind of reader, the skill in `skills/portals-http/SKILL.md` gives the steps, with curl.

This is CEIL Portals, version 1.

The paradigm itself is described from [The two frames](#the-two-frames) to [The error codes](#the-error-codes). [The frame as text and as bytes](#the-frame-as-text-and-as-bytes) and [Over HTTP](#over-http) describe what comes with it, and the sections after them are about this repository.

A reader who only opens a portal over HTTP can start with [What each side keeps](#what-each-side-keeps), [An exchange, step by step](#an-exchange-step-by-step) and [Over HTTP](#over-http). The skill names the rules that it relies on.

## Terminology

- A program **exposes actions under a name** so that other programs can call them.
- **A visitor** is a program that enters a name to call its actions.
- **The host** is the other side of the connection, the side that exposes the name. It can call the visitor back.
- **A name** is what a host is exposed under. It is the host's id in the frames. Each action has **an action name**, which the key `call` carries.
- **A connection** joins one visitor and one host, from entering to leaving.
- **A portal** is a connection: a visitor opens a portal to a host when it enters a name. The rules use the term connection.
- **A side** is the visitor or the host of a connection.
- **A portals core** is what a program creates to send and receive frames. It exposes actions under names, enters names that others expose, or both. When it sends or receives a frame, the rules call it the sender or the receiver.
- **A medium** is what frames travel over, such as a socket, HTTP, a serial line or a radio.
- **An ether** is the code that carries frames over one medium. One link of an ether can carry many connections.
- **A link** is one channel of an ether, such as one socket or one serial line. A frame arrives on a link and is sent on a link.
- A link is **dedicated** when every frame that arrives on it is meant for the receiver, as on a socket, a pipe or one HTTP request. It is **shared** when frames for other receivers arrive on it too, as on a radio channel.
- **A packager** is the code that packs a frame into what an ether carries, such as text or bytes, and unpacks what arrives. Only the packager knows what a frame looks like as data.
- **An entry** is one call or one reply that a side sends in a connection. A connection frame carries entries in its `queue`, each with its `index`.
- **A reply** is an entry that carries the result of a call. A side **responds** when it sends a frame because a frame arrived. **A response** is always an HTTP response.
- A side **accepts** an entry when it treats the entry as the next of the other side's entries and acts on it. Rule 8 defines which entry that is.
- An entry is **acknowledged** when a frame from the other side carries a `sync` greater than or equal to its index (rule 18).
- **A space** is the standard type of what a compute environment exposes under a name: organised data and functions. It has a schema, and it is accessed with get, set and call. It reports `type: "space"` in its reply to `@describe`. A space may also have the action `observe`, which notifies a visitor when a value changes; a space without it replies to that call with `unknown`. The space is defined by the space libraries, not by the frames.

## The two frames

```
a connection frame         { from, to, sync, queue: [ entry, ... ] }
the ended frame            { from, to, error }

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
| `call` | The name of the action to run. It is not empty |
| `reply` | The index of the call that this entry replies to |
| `payload` | A value: the input of a call, or its result. Which values are possible is up to the packager: any JSON value as text, any CBOR value as bytes. The key is omitted when there is none. `null` is a value, and is not the same as no payload |
| `error` | `code` and `message`: how a call ended without a value, or why the connection is over |
| `code` | One of the five codes in [The error codes](#the-error-codes) |
| `message` | A human-readable message. No receiver acts on it. It may be omitted |
| `v` | Not a key of version 1. A frame of a later version states the number of its version here, so an object with this key is a frame of another version (rule 20) |

## What each side keeps

Each side numbers the entries that it creates in a connection. For each connection, a side keeps at least three things:

- its next index;
- its `sync`: the index of the last entry of the other side that it has accepted;
- its queue: its own entries that the other side has not acknowledged yet.

A host also keeps the first index that it used (rule 5). When the ether reports who sent a frame, each side also keeps one sender for the connection (rule 19).

A connection frame carries the sender's `sync` and its queue, or the oldest part of its queue (rule 7). It is a copy of the sender's state, so it can be sent again at any time. A receiver removes from its own queue the entries up to the frame's `sync`, accepts the frame's entries that are next in order, and skips the others (rule 8). A sender resends its entries until they are acknowledged (rule 18). So within a connection, a frame that is lost, duplicated or delayed does no harm.

In a frame, `index` counts the sender's entries, while `sync` and `reply` are indexes of the receiver's entries.

## An exchange, step by step

A host exposes `sensor`, which has one action, `read`. A visitor, whose id is shortened to `3a1a…` here, enters, asks what the name offers, calls `read`, and leaves. `→` marks a frame from the visitor, and `←` a frame from the host.

1. **The visitor enters** (rule 2). Its first entry has the index 1, and its `sync` is 0, because it has accepted nothing yet.

   ```
   → { from: "3a1a…", to: "sensor", sync: 0, queue: [ { index: 1, call: "@enter" } ] }
   ← { from: "sensor", to: "3a1a…", sync: 1, queue: [ { index: 40961, reply: 1 } ] }
   ```

   The host admits the visitor (rule 3). Its `sync`, 1, acknowledges `@enter`. Its reply has the index 40961, a number that the host picked at random, and `reply: 1` is the index of the visitor's call.

2. **The visitor calls `@describe`.** It accepted the host's reply, so its `sync` is 40961 (rule 4). `@enter` is acknowledged, so the queue does not carry it, and the call gets the visitor's next index, 2.

   ```
   → { from: "3a1a…", to: "sensor", sync: 40961, queue: [ { index: 2, call: "@describe" } ] }
   ← { from: "sensor", to: "3a1a…", sync: 2, queue: [ { index: 40962, reply: 2, payload: { id: "sensor", … } } ] }
   ```

   A `sync` of 40961 is the index of one of the host's entries, so the host accepts the frame's entries (rule 5), and the connection has opened. The host's reply is its next entry, 40962.

3. **The visitor calls `read`**, and the reply carries the temperature.

   ```
   → { from: "3a1a…", to: "sensor", sync: 40962, queue: [ { index: 3, call: "read" } ] }
   ← { from: "sensor", to: "3a1a…", sync: 3, queue: [ { index: 40963, reply: 3, payload: { celsius: 21 } } ] }
   ```

4. **The visitor acknowledges the reply.** A reply is an entry like a call: the host resends it until a frame from the visitor carries a `sync` of 40963 or more (rule 18). With nothing else to send, the visitor sends its `sync` and an empty queue. No frame comes back, because this one carries no entries.

   ```
   → { from: "3a1a…", to: "sensor", sync: 40963, queue: [] }
   ```

5. **The visitor leaves** (rule 10). No frame comes back.

   ```
   → { from: "3a1a…", to: "sensor", error: { code: "gone", message: "left" } }
   ```

If the host's first frame is lost, the visitor sends its first frame again and gets the same reply (rules 2 and 5). If the frame of step 3 arrives twice, `read` runs once, because the second copy of entry 3 is a duplicate (rule 8).

## The rules

In the rules, "must" and "must not" mark what a side is required to do, and "may" marks what is optional. A sentence without them defines a term or explains a consequence.

Rules 2 and 4 apply to a visitor, rule 3 to a host, and the others to both sides.

### Ids

1. The host's id must be the name it is exposed under, which is fixed and public. A visitor must make a new id for each connection, from an unpredictable random source, with at least 64 random bits. Only the two sides are meant to know it, and it is only as secret as the medium. Both ids must have the form given in [The keys](#the-keys).

### Beginning a connection

2. A connection must begin with the visitor's frame: `sync` 0 and one entry, the call `@enter` with the index 1. Until that call is replied to, the visitor must send this frame and no other. It may give up, and then it must send the ended frame.
3. A receiver that does not know the connection must treat this frame as the first frame of a connection if the frame is addressed to a name that the receiver exposes. If it admits the visitor, it must reply to `@enter` with a reply that carries nothing. It must pick the index of that reply at random, using at least 16 random bits, and continue counting its entries from there. If it rejects the visitor, it must respond with the ended frame and the code `denied` instead, and keep no state. If it cannot hold the visitor, it must respond with the ended frame and the code `failed` instead, and keep no state.
4. The visitor must accept the reply to `@enter` whatever its index, and count the host's entries from there. It must not read a payload in that reply. An error in that reply means that the visitor is rejected: the visitor must end the connection, and its ended frame must pass that error on.
5. Once a host has begun a connection, the `sync` of each frame from the visitor decides what the host must do with that frame:

| The frame's `sync` | What it means | What the host must do |
| --- | --- | --- |
| 0 | The frame was sent before the visitor accepted the reply to `@enter` | Accept nothing, and respond with its state, so that the reply is resent |
| The index of one of the host's own entries in this connection: not below the first index it used, and not above the last | The host treats the frame as from this connection | Accept its entries (rule 8) |
| Any other number | The host treats the frame as not from this connection | Respond with the ended frame and the code `gone`, and forget the connection |

A visitor must test the `sync` of each frame from the host as well. A `sync` below 1, or above the index of the visitor's last entry, means that the frame is not from this connection: the visitor must respond with the ended frame and the code `gone`, and forget the connection. Until `@enter` is replied to, the visitor has sent no other entry (rule 2), so only a `sync` of 1 is valid.

A host admits a visitor when it replies to `@enter` (rule 3). For the host, the connection has opened later, when a frame from the visitor first has a `sync` of the second kind. For a visitor, the connection has opened when it accepts the reply to `@enter`, unless that reply carries an error (rule 4).

Before the connection has opened, the host may forget it at any time, for example when it needs to free up space. When it does so is up to each library. One case shows why it matters: a late copy of a first frame begins a connection that never opens. If the host's reply arrives on a dedicated link, the program that receives it responds with the ended frame and `gone` (rule 11), and the host forgets the connection. On a shared link, only the host forgetting the connection clears it. A visitor that comes back to a forgotten connection receives `gone`. To continue, it must enter again.

A host that follows rule 3 never puts an error into the reply to `@enter`; it responds with the ended frame instead. Rule 4 defines what a visitor does if it receives one anyway.

### Why the host counts from a random number

The visitor makes the id. Without rule 3, the host would contribute nothing of its own to a connection: its side would always begin with entry 1. A frame of a connection that the host has forgotten, because the connection ended or because the host restarted, could then begin it again under the same id, and a call could run a second time.

With a random start, a `sync` from the forgotten connection does not match the new one, and the host responds with `gone` (rule 5). With 16 random bits, a late frame still matches about once in 65,000 such accidents. A host that needs better odds picks more bits.

A random start does not stop someone who has the id and can read the host's frames. Identifying the sender is still the medium's job. Rule 19 defines what a side does when the medium identifies the sender.

### Entries

6. `index` counts one side's entries: a visitor must count from 1, and a host from its random number.
7. A connection frame must carry the sender's entries that are not acknowledged yet, oldest first, without skipping any. It may stop before the last one. The rest follow once the first ones are acknowledged.
8. A receiver must accept an entry only if its index is one more than the index of the last entry it accepted. The reply to `@enter` is the one exception (rule 4). Any other entry must be skipped: a duplicate is dropped, and an early one is resent later. So an action runs once, however many times its call arrives. A receiver may leave the next entry unaccepted for the moment, for example while it has no space for the reply. The entry is resent (rule 18).
9. An entry must either call or reply, never both. A call must not carry an error. A reply carries a value, an error or neither, and must not carry both. `null` is a value in its own right.

### Ending a connection

10. The receiver of the ended frame must end the connection, and must not respond to it, even if its error cannot be read. Leaving means sending the ended frame with the code `gone`. A host that stops exposing a name must end each of its connections under that name with the ended frame and the code `gone`.
11. When a receiver gets a connection frame for a connection that it does not know, and the frame is not the first frame of a connection (rule 3), it must respond with the ended frame and the code `gone` if the frame can only have been meant for it: the frame is addressed to a name that the receiver exposes, or it arrived on a dedicated link. Otherwise, it must not respond. How a receiver knows the kind of a link is in [What an ether provides](#what-an-ether-provides).
12. Numbers go up to 4,294,967,295, and every side must be able to read any number up to that limit. A side that would need a larger number must end the connection with the code `gone`. To continue, the visitor must enter again. A host can reach this limit when it replies, after the action has run.

### Handling unreadable input

13. A frame of one of the two kinds is an object whose `from` and `to` are ids, with either `queue` or `error`, but not both, and without `v`. Anything else must be dropped, unless it is a frame of another version (rule 20).
14. A receiver tolerates three things. A key that it does not know must be ignored. A code that it does not know must be read as `failed`. A call to a reserved action name that it does not know must be replied to with `unknown`.
15. Anything else that a receiver cannot read, in a connection frame of a connection that it knows, ends the connection: the receiver must send the ended frame with the code `failed`. An entry must be read in full when it is the next one to accept. A duplicate or an early entry must be skipped by its index alone. An entry whose index cannot be read cannot be skipped: it ends the connection when the receiver comes to it. The entries before the one that cannot be read stay accepted, and the receiver must accept nothing after it. This rule relies on a guarantee of every ether, listed in [What an ether provides](#what-an-ether-provides).

### Indexes, replies and acknowledgement

16. A side must assign each entry its index when the entry is created: a call when it is made, a reply when its action has ended. So a reply to an action that ended later never has a smaller index than a reply to one that ended earlier. Replies need not follow the order of their calls.
17. Every call that is accepted must be replied to once, by one entry whose `reply` is the call's index, immediately or later. A reply that refers to no pending call must be ignored. What the reply carries is in [When a call is accepted](#when-a-call-is-accepted).
18. An entry is acknowledged when a frame from the other side carries a `sync` greater than or equal to its index. A side that receives a frame with entries must send its `sync`, whether it accepted any of them or not: a duplicate means that its last `sync` did not arrive. If it accepted none of them and has unacknowledged entries, it may send its `sync` with the frame that resends those. A side must resend its unacknowledged entries until they are acknowledged.

### Sender identity

19. When the ether reports who sent a frame, each side must remember one sender for a connection: a host remembers who began it, and a visitor remembers who sent the frame whose reply to `@enter` it accepted. A side must drop every later frame of that connection that comes from anyone else, including the ended frame, and must not respond to such frames.

### Frames of another version

20. A frame of another version is a frame whose two ids can be read, and that does not have the form of version 1. As text, it is an object with the key `v` whose `from` and `to` are ids. As bytes, it is a list whose first item is an unsigned integer other than 0 and 3, and whose second and third items are ids. A receiver must not read anything else in such a frame. If the receiver knows a connection between the two ids, it must end that connection with the code `failed`, as in rule 15. Otherwise, it must respond with the ended frame and the code `failed` if the frame is addressed to a name that it exposes, and it must not respond in any other case. So a visitor that enters a host of another version is rejected with `failed`, and two sides of different versions stop responding to each other: the response is the ended frame of version 1, and no side of any version responds to that frame ([What never changes](#what-never-changes)).

### What an ether provides

The rules rely on the ether for three things:

- A frame arrives whole or not at all (rule 15).
- For each frame that arrives, the ether reports whether its link is dedicated or shared (rule 11).
- When the medium identifies the sender, the ether may also report who sent each frame (rule 19).

## When a frame arrives

This list adds nothing to the rules: it gives the order in which they apply. A receiver goes through these checks in order, and the first one that applies decides. The numbers are the rules.

1. **The data is not a frame** (13): the receiver drops it.
2. **The receiver remembers a sender for the frame's connection, and the ether reports another one** (19): the receiver drops it.
3. **The frame is of another version** (20): if the receiver knows the connection, it ends the connection with `failed`. If it does not, it responds with the ended frame and `failed` if the frame is addressed to a name that it exposes. Otherwise, it does not respond.
4. **The frame is the ended frame** (10): if the receiver knows the connection, the connection is over. The receiver never responds.
5. **The receiver does not know the connection:**
   - The frame has `sync` 0, its first entry is the call `@enter` with the index 1, and it is addressed to a name that the receiver exposes (3): the receiver admits the visitor and begins the connection, or rejects the visitor with the ended frame and `denied`. If it cannot hold the visitor, it responds with the ended frame and `failed`.
   - Any other frame (11): the receiver responds with the ended frame and `gone` if the frame is addressed to a name that it exposes or arrived on a dedicated link. Otherwise, it does not respond.
6. **The receiver knows the connection:**
   - The frame's `sync` or `queue` cannot be read (15): the receiver ends the connection with `failed`.
   - The receiver is the host, and the `sync` is 0 (5): it accepts nothing, and responds with its state.
   - The `sync` is not the index of one of the receiver's own entries (5): the receiver ends the connection with `gone`.
   - Otherwise, the receiver does three things:
     1. It removes from its queue its own entries up to the `sync` (18). A visitor that is not admitted yet keeps `@enter` (2).
     2. It goes through the frame's entries in order. It ends the connection with `failed` at an entry whose index it cannot read (15), and skips an entry that is not the next one (8). It reads the next one in full: if it cannot read it, it ends the connection with `failed` (15); otherwise it accepts it, or leaves it for later (8), and then it may leave the rest of the frame as well. A visitor that is not admitted yet accepts only the reply to `@enter`, whatever its index (4). When it accepts that reply, it removes `@enter` from its queue, and remembers the sender of the frame if the ether reports one (19).
     3. If the frame carried entries, it sends its `sync`. If it accepted none of them and has unacknowledged entries, it may do so with the frame that resends those (18).

## When a call is accepted

This list adds nothing to the rules, [The reserved names](#the-reserved-names) and [The error codes](#the-error-codes): it gives the order in which they apply. A side that accepts a call replies to it once (rule 17), and the first line that applies decides what the reply carries:

1. **The side is the host, and it does not allow this caller to call this action name:** the error `denied`.
2. **The action name is `@enter`:** the error `failed`.
3. **The action name is `@describe`:** the side replies with its description.
4. **The side has no action with this name**, which includes every other action name that starts with `@` (rule 14): the error `unknown`.
5. **Otherwise, the action runs.** The reply carries its value, or nothing if there is none. If the action ends with an error, the reply carries it: with the code that the action gives, which may be any of the five, or with `failed` if it gives none. A result that cannot be carried in a frame becomes `failed` as well.

The reply gets its index when the action has ended (rule 16).

## The reserved names

Action names that start with `@` are reserved. A side must not give an action such a name.

| Name | Usage | Returns |
| --- | --- | --- |
| `@enter` | The visitor's first entry. Anywhere else, it is replied to with `failed` | Nothing |
| `@describe` | An entry to either side, like any call | The side's description of what it provides: `{ id, description, type, actions }`. A host describes what it exposes under the name. A visitor describes the actions that it provides for the host to call, and its description has no `id`. See `describe.schema.json` |

Neither name takes a payload, and a payload that is present is not read. A first frame that carries more entries after `@enter` still counts as the first frame of a connection, and the entries after `@enter` are not read, but a visitor must not send such entries (rule 2).

Whether a call is allowed is checked first: a call that the host does not allow is replied to with `denied`, whatever its action name. The one exception is the `@enter` that begins a connection: a rejected visitor gets the ended frame instead of a reply (rule 3). [When a call is accepted](#when-a-call-is-accepted) gives the full order.

## The error codes

| Code | A side itself sends it in a reply when | A side sends it in the ended frame when |
| --- | --- | --- |
| `denied` | It is the host, and it does not allow this caller to call this action | It is the host, and it rejects the visitor (rule 3) |
| `unknown` | It has no action with that name | Never, apart from the case of rule 4 |
| `failed` | The action ended with an error and gave no code, the result of the call cannot be carried in a frame, or the call is an `@enter` that does not begin a connection | It could not read something (rule 15), it received a frame of another version (rule 20), or it is a host that cannot hold the visitor (rule 3) |
| `gone` | Never. Only an action ends its call with it | It leaves (rule 10), has stopped exposing the name (rule 10), has run out of numbers (rule 12), or does not know the connection (rules 5 and 11), which includes a frame for a name that it does not expose |
| `timeout` | Never. Only an action ends its call with it | Never, apart from the case of rule 4 |

In a reply, a code can also come from the action. An action may end its call with an error that carries any of the five codes, for example to pass on the code of a call that it made. What the code means is then up to the action, or to the type of what is exposed (see [Out of scope](#out-of-scope)).

A visitor that finds an error in the reply to `@enter` passes that error on in its ended frame, whatever its code (rule 4).

A caller whose connection ends gets `gone` for every call that was still pending, and a caller that stops waiting gets `timeout`. Both are generated on the caller's own side, by its library or by the application that uses it. In either case, the result of the call is not known.

## The frame as text and as bytes

How a frame is packed is up to the packager, and a program may use any packager. Two ways of packing come with the paradigm, as text and as bytes, so that packagers from different authors can work together. Both ends of a link must use the same one.

**As text**, a frame is the UTF-8 bytes of the JSON that `frame.schema.json` describes. A payload is any JSON value. An object with the key `v`, whose `from` and `to` are ids, is a frame of another version (rule 20).

**As bytes**, a frame is CBOR, in lists with a fixed order:

```
a connection frame         [0, from, to, sync, [entry, ...]]    { from, to, sync, queue }
the ended frame            [3, from, to, code, message?]        { from, to, error }

an entry that calls        [index, name, payload?]              { index, call, payload }
an entry that replies      [index, reply, code, body?]          { index, reply, payload }  or  { index, reply, error }
```

In this section, a writer is the code that packs a frame, and a reader is the code that unpacks one.

- The first item of a frame identifies the kind of frame: 0 for a connection frame, 3 for the ended frame.
- An item marked `?` is present only when there is one.
- Ids are text strings of ASCII characters, one byte each, as described in [The keys](#the-keys). Action names and messages are UTF-8 text strings. Indexes (`index` and `reply`), `sync` and codes are unsigned integers up to 4,294,967,295.
- Outside a payload, a number, a length and a count are written in 1, 2, 3 or 5 bytes. A writer uses the shortest of these that fits, and a reader reads any of them. CBOR's 9-byte numbers, and indefinite-length lists, maps, text strings and byte strings, are not read.
- A call's second item is a text string, and a reply's is a number. That is how the two are distinguished.
- In a reply, a code of 0 means a value, and the body is the payload. Any other code is an error, and the body is the message, as a text string. In a reply and in the ended frame, 1 is `denied`, 2 `unknown`, 3 `failed`, 4 `gone` and 5 `timeout`. A reply with code 0 and no body carries nothing, like the reply to `@enter`.
- A payload is any CBOR value, wrapped in a byte string. Each entry is wrapped in a byte string too. So every part states its length in bytes: a reader can skip one in a single step, and never reads inside a payload.
- A code above 5 is read as `failed`, and so is a code of 0, or a missing code, in the ended frame.
- Items after the ones listed here are ignored, in a frame and in an entry.
- A list that starts with another unsigned integer, with a `from` and a `to` that are ids, is a frame of another version (rule 20). The earlier version used 1 and 2. Any other bytes that are not a list starting with 0 or 3, with a `from` and a `to` that are ids, are not a frame, and are dropped (rule 13).

The frame that carries the reply to `read`, from step 3 of [An exchange, step by step](#an-exchange-step-by-step), as text, with the visitor's id in full:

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

## Over HTTP

How frames are carried is up to the ether, and a program may use any ether. This section is not part of the paradigm: it describes one way to carry frames over HTTP, as an example that any program may follow. An ether that follows it works with every other ether that does, and a client with nothing but HTTP can open a portal.

A server that exposes names over HTTP has one address. A request carries one frame to it, and the response carries at most one frame back. The client is always the visitor and the server the host: the server calls the client back in its responses, but it cannot begin a connection. To the server, each request is a dedicated link. So the server always responds with the ended frame and `gone` to a connection frame for a connection that it does not know, and that is not the first frame of a connection (rule 11).

- **The request**: the client sends a `POST` to that address. The body is one frame, packed, and `Content-Type` names how it is packed: `application/json` for a frame as text and `application/cbor` for a frame as bytes (see [The frame as text and as bytes](#the-frame-as-text-and-as-bytes)), or the media type of a custom packager. The request has `Authorization: Bearer <token>` if the server requires a token.
- **`200`**: the body is one frame, packed as the frame of the request was, or empty if the server has nothing to send at the moment. The server may hold a request open for a while before it sends a response with an empty body (long polling). A client treats any other `2xx` status the same way. A request that carried the ended frame gets an immediate response with an empty body. A request body that is not a frame is dropped (rule 13), so its response is empty as well.
- **`401`, `403`, `404` or `415`**: the server rejects this client. `415` means that the server does not read frames packed as the request's `Content-Type` names, and the `Accept` header of its response names the media type that it reads. Any further request gets the same response, so the client must stop sending requests.
- **Any status that is not `2xx`, `401`, `403`, `404` or `415`, or no response**: the request failed. The client resends the same frame after a delay.

A client that only makes requests cannot be reached: a frame reaches it only as the body of a response. So, to receive more, it polls again with its newest frame. That is safe: the server skips the entries that it has already accepted, by their index (rule 8), and resends its unacknowledged entries (rule 18). A client that wants to receive the server's frames as soon as the server has something to send keeps one such request open for each connection. It sends the ended frame once, and resends it only while that request fails. When a response carries the ended frame, the client stops polling for that connection (rule 10).

A server can send a frame only in a response, and a response can be lost. So while the server has unacknowledged entries for a connection, the response to each frame of that connection carries them.

Over HTTP, with each frame as text, the exchange in [An exchange, step by step](#an-exchange-step-by-step) looks like this, with the visitor's id `3a1aa6e23fe54021` in full. The responses of steps 4 and 5 are empty, and a server may hold such a request for a while before it responds (long polling). Each request body (`→`) is followed by the body of its response (`←`):

```
1 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":0,"queue":[{"index":1,"call":"@enter"}]}
  ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":1,"queue":[{"index":40961,"reply":1}]}
2 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40961,"queue":[{"index":2,"call":"@describe"}]}
  ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":2,"queue":[{"index":40962,"reply":2,"payload":{"id":"sensor","description":"A temperature sensor","actions":{"read":{"description":"The temperature now.","output":{"celsius":"number"}}}}}]}
3 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40962,"queue":[{"index":3,"call":"read"}]}
  ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[{"index":40963,"reply":3,"payload":{"celsius":21}}]}
4 → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40963,"queue":[]}
  ← (empty)
5 → {"from":"3a1aa6e23fe54021","to":"sensor","error":{"code":"gone","message":"left"}}
  ← (empty)
```

If the response of step 1, 2 or 3 is lost, the same request, resent, gets the same response, because the host's entry is not acknowledged yet. If the frame of step 4 is resent, its response is empty again, because the host still has nothing to send.

If an action does not end immediately, the response to its call only acknowledges the call: `{"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[]}`. The reply comes in a later response.

## Files

| File | Description |
| --- | --- |
| `frame.schema.json` | The frame as JSON Schema (draft 2020-12) |
| `describe.schema.json` | What the reserved action `@describe` returns |
| `examples.json` | The test cases: frames and `@describe` results, valid and invalid, each with a name. A valid frame also has its bytes, `another` lists frames of another version as bytes, and `dropped` lists byte strings that are not frames |
| `examples.txt` | The frames of `examples.json` as bytes, one per line, for a library that does not read JSON. `check.mjs` generates it |
| `check.mjs` | Checks the examples, or your own frames, against the schema, and keeps `examples.txt` in sync with `examples.json` |
| `skills/` | Skills, each of which walks an agent, or a person, through one task. There is one: `portals-http/SKILL.md`, which explains how to open a portal over HTTP, step by step with curl |
| `v0/` | The earlier version of the frames |
| `LICENSE` | The MIT licence of the schemas, the test cases and the programs |
| `TRADEMARK.md` | When a program may state that it complies with CEIL Portals |

## Testing

With Node 22 or later:

```sh
node check.mjs                 # the examples, and examples.txt in sync with them
node check.mjs --write         # the same, after writing examples.txt from examples.json
node check.mjs frames.jsonl    # your own frames, one per line
```

It prints each check and ends with PASS or FAIL. It has no dependencies. The schemas are plain JSON Schema, so any validator can read them. It checks the shape of a frame, not whether a library follows the rules. The schema describes a valid frame and is not a filter for arriving frames: what a receiver does with data that is not a valid frame is in rules 13 to 15.

A library is expected to pass the test cases in its own tests: it accepts each valid frame, and accepts nothing from an invalid one. A library with a packager for the paradigm's bytes also writes each valid frame as exactly its bytes, reads those bytes back to the same frame, reads each byte string in `another` as a frame of another version with its two ids, and drops each byte string in `dropped`. Most of those are the first frame of a connection, `[0, "a1", "sensor", 0, [<[1, "@enter"]>]]`, with one thing changed. A library that does not read JSON finds the bytes in `examples.txt`, whose header describes its format.

## What never changes

Five things hold for this version of the frames and for every later version:

- Every frame of every version carries the ids of the sender and of the receiver at its top level: as text in the keys `from` and `to`, and as bytes in its second and third items.
- As bytes, every frame of every version is a list whose first item is an unsigned integer that identifies the kind of frame. The numbers 0 and 3 are reserved for version 1, and 1 and 2 for the earlier version. A later version must use new numbers.
- As text, every frame of a later version has the key `v`, with the number of its version. A frame of version 1 does not have that key, and neither does a frame of the earlier version.
- The numbers and the keys of version 1 never change their meaning. A receiver handles a frame of another version as rule 20 states, and drops anything else that it does not know (rule 13).
- A side of every later version reads the ended frame of version 1, as text and as bytes, and must not respond to it. So an exchange between two sides of different versions always stops: a side of version 1 responds to a frame of another version only with the ended frame (rule 20), and no side responds to that frame.

## Out of scope

- **How another ether carries a frame**: over a socket, a serial line or a radio, and how one frame is separated from the next. Each ether decides that, and provides what [What an ether provides](#what-an-ether-provides) lists.
- **How a payload packed one way is converted into another**, which a relay between two links with different packagers needs.
- **What an action takes and returns.** Each side describes that itself, in its reply to `@describe`, in whatever form it chooses.
- **Tokens.** Which token a server accepts over HTTP, and how a client gets one, is up to the server.
- **Finding a name**: how a visitor learns the name to enter, and, over HTTP, the address of the server that exposes it.
- **Types of what is exposed**, such as the space (see [Terminology](#terminology)), are agreements above the frames, not frames. The host states the type in its reply to `@describe`.
- **Entering again after `gone`.** A library does not do it automatically. The application that uses the library decides.
- **Sizes and times**: how large a frame may be, how often a side resends its entries (rule 18), how long a server holds a request over HTTP, and how long a client waits before it polls again. Each library, or each program, sets them. A side that resends at an interval shorter than the round-trip time resends entries whose acknowledgement is still in transit.
- **When a quiet connection is forgotten, and how many connections a portals core holds.** Each library sets that. [Beginning a connection](#beginning-a-connection) describes a case that only forgetting clears.

## Licence

The text, every `.md` file in this repository, is under the Creative Commons Attribution 4.0 licence (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/. The schemas, the test cases and the programs are under the MIT licence, Copyright (c) 2026 ceil.dev: see `LICENSE`.

Neither licence grants the right to use the name CEIL Portals, a trademark of ceil.dev: [`TRADEMARK.md`](TRADEMARK.md) explains when a program may state that it complies with CEIL Portals.
