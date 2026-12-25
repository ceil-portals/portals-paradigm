---
name: portals-http
description: This skill covers opening a portal over HTTP, by hand or from a script, with curl or fetch (entering a name, asking what it offers with @describe, calling its actions, reading the replies, leaving), in version 1 of the frames as the portals paradigm describes them. It applies when a task is to call an action that a server exposes at an HTTP address, to try or debug such a server with curl, or to read or build the JSON frames of such an exchange.
---
<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# Open a portal over HTTP

## What portals is

Portals lets one compute environment reach another: a browser page, a server, a phone app, a microcontroller. One side exposes actions under a name, and the other enters that name and calls them. The name is a fixed id. The side that **exposes** it is the **host**, and the side that enters it is the **visitor**. The host can call the visitor back. A **connection**, also called a **portal**, joins one visitor and one host, from entering to leaving. Everything the two sides send each other is a **frame**, and there are two kinds. The connection frame `{ from, to, sync, queue }` carries the sender's calls and replies, its **entries**, and in `sync` how far it has accepted the other side's entries. The ended frame `{ from, to, error }` indicates that the connection is over. An **ether** carries the frames, for example over HTTP, a socket or a serial line.

The paradigm's README, `../../README.md` relative to this file, is the authoritative reference, and every exact answer is there. This file explains what to do and in what order, and cites the README's rules by number.

## Before anything else

1. Read the whole README first. Every step below relies on it.
2. Know the repository's other files, next to its README:
   - `frame.schema.json`: the frame as JSON Schema.
   - `describe.schema.json`: what the reserved action `@describe` returns.
   - `examples.json`: frames and `@describe` results, valid and invalid, each with a name.
   - `check.mjs`: checks frames against the schema. From the repository's folder, `node check.mjs` checks the examples, and `node check.mjs frames.jsonl` checks your own frames, one per line. It requires Node 22 or later and nothing else.
3. `v0/`, also next to the README, holds the earlier version of the frames, and nothing from it is used with version 1.

## What you need

You need the server's address (`$ADDRESS` below), the name to enter (`sensor` below), and a token if the server requires one. The frames below are the exchange in the README's section "Over HTTP", in the same order.

For each connection, keep these from one request to the next, as the README's section "What each side keeps" describes:

- your id;
- your next index;
- your `sync`: the index of the last entry of the other side that you have accepted;
- your queue: your entries that the other side has not acknowledged yet.

Build every connection frame you send from them: your `sync`, and your queue, oldest first, as rule 7 requires.

## The steps

1. **Make an id** (rule 1). `openssl rand -hex 8` prints 16 hex digits, which are 64 random bits. Below, `3a1aa6e23fe54021` stands for yours.

2. **Enter** (rule 2):

   ```sh
   curl -sS -w '\n%{http_code}\n' -X POST "$ADDRESS" \
     -H 'Content-Type: application/json' \
     -d '{"from":"3a1aa6e23fe54021","to":"sensor","sync":0,"queue":[{"index":1,"call":"@enter"}]}'
   ```

   The body is the frame as JSON text, and the `Content-Type` header names that. If the server requires a token, add `-H "Authorization: Bearer $TOKEN"`. curl prints the body, then the status on a separate line. Every later step is the same command with a different frame. From a script, the same request is `fetch(address, { method: "POST", headers: { "Content-Type": "application/json" }, body })` with the frame as the body string, and `await response.text()`, which is `""` for an empty body.

3. **Read the response.** You are admitted if it is the reply to `@enter`:

   ```
   ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":1,"queue":[{"index":40961,"reply":1}]}
   ```

   Accept it whatever its index, and do not read a payload in it (rule 4). Your `sync` is now 40961. Its `sync`, 1, acknowledges your `@enter` (rule 18), so your queue is empty, and your next index is 2 (rule 6). On an empty body, resend the same frame (rule 2). On anything else, see "When something else comes back" below.

4. **Ask what the name offers**, with a call to `@describe` at your next index:

   ```
   → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40961,"queue":[{"index":2,"call":"@describe"}]}
   ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":2,"queue":[{"index":40962,"reply":2,"payload":{"id":"sensor","description":"A temperature sensor","actions":{"read":{"description":"The temperature now.","output":{"celsius":"number"}}}}}]}
   ```

   Its `reply`, 2, is the index of your call (README, "The keys"), and its `sync`, 2, acknowledges that call (rule 18). Its index, 40962, is the next after your `sync`, so accept it (rule 8): your `sync` is now 40962. The payload is what `describe.schema.json` describes, with the actions by name.

5. **Call an action** the same way, with its name, and with a `payload` if it takes one:

   ```
   → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40962,"queue":[{"index":3,"call":"read"}]}
   ← {"from":"sensor","to":"3a1aa6e23fe54021","sync":3,"queue":[{"index":40963,"reply":3,"payload":{"celsius":21}}]}
   ```

   Its `sync`, 3, acknowledges your call. Accept the reply: your `sync` is now 40963.

6. **Acknowledge** what you accepted. With nothing else to send, send your `sync` with an empty queue (rule 18):

   ```
   → {"from":"3a1aa6e23fe54021","to":"sensor","sync":40963,"queue":[]}
   ```

   The body of the response is empty, because the host has nothing left to send. The server may hold the request for a while before it responds (long polling).

7. **Leave** (rule 10). No frame comes back, so the body is empty:

   ```
   → {"from":"3a1aa6e23fe54021","to":"sensor","error":{"code":"gone","message":"left"}}
   ```

## When something else comes back

- **An empty body.** The server had nothing to send at that moment. To receive a reply that comes later, or a call from the host, resend your newest frame. The server may hold that request open for a while (README, "Over HTTP"). If the body is empty every time, check your frame with `check.mjs`, because a body that is not a frame is dropped (rule 13).
- **A frame whose `sync` acknowledges your call, with no reply to it.** The call was accepted and its action has not ended. Remove the call from your queue, and resend your newest frame until the reply comes.
- **A frame whose `sync` does not acknowledge your call.** The host has not accepted the call yet (rule 8). Keep the call in your queue with the same index, and resend your newest frame.
- **No response, or a status that is not `2xx`, `401`, `403`, `404` or `415`.** Wait, then resend the same frame. The README's section "Over HTTP" explains why that is safe.
- **401, 403, 404 or 415.** Stop, and send no further requests (README, "Over HTTP"). `415` means that the server does not read frames as JSON text: the `Accept` header of the response names the media type that it reads.
- **A frame whose `sync` is 0, or above the index of your last entry.** The frame is not from this connection. Send the ended frame with the code `gone` (rule 5). To continue, enter again with a new id (rules 1, 2).
- **An entry that is not the next after your `sync`.** Skip it, and keep your `sync`, as rule 8 requires. Still send your `sync` in your next frame (rule 18).
- **A frame with more than one entry.** Accept the entries in order, one at a time, as rule 8 requires.
- **A call from the host**, an entry with `call`. Run it, then send a reply entry at your next index, with `reply` set to the call's index (rules 16, 17). The README's section "When a call is accepted" lists what the reply carries. For an action you do not have, reply with the error `unknown`. For `@enter`, reply with `failed`. For `@describe`, reply with a description of what you provide, with no `id`: `{"actions":{}}` if you provide no actions, or with `{}` under the name of each action that you provide (README, "The reserved names"). For any other name that starts with `@`, reply with `unknown` (rule 14).
- **A reply with an error.** The call ended without a value. The README's table "The error codes" explains what each code means when the host itself sends it. A code can also come from the action, and then the action or its type defines what it means.
- **An error in the reply to `@enter`.** You are rejected. Send the ended frame, with that error (rule 4).
- **A connection frame with no reply to `@enter`, in response to your first frame, every time.** The host still knows a connection under your id. Make a new id and enter again (rule 1).
- **The ended frame.** The connection is over: do not respond to it (rule 10). With `denied`, you are rejected (rule 3). With `gone` in response to your first frame, the server exposes nothing under that name (rule 11). With `gone` later, the result of each call that was still pending is not known (README, "The error codes"). With `failed` in response to your first frame, the host cannot hold another visitor: enter again later (rule 3). With `failed` later, something in a frame of yours could not be read (rule 15): check your frames with `check.mjs`. To continue, enter again with a new id (rules 1, 2).

The following numbers are a starting point, not rules. A server holds a request for up to 25 seconds. After a failure, a client waits half a second, then twice as long each time, up to 30 seconds, and gives up after a minute of failures. After an empty body that came immediately, it waits a quarter of a second before it polls again.
