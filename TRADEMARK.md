<!-- SPDX-License-Identifier: CC-BY-4.0 -->

# The name CEIL Portals

CEIL Portals is the name of what this paradigm defines, the frames and their rules, and of the portals libraries that ceil.dev publishes for it. It is a trademark of ceil.dev. The licences cover the code and the text: anyone may use, change and share the portals libraries and the schemas, test cases and programs of this paradigm under the MIT licence, and its text under CC BY 4.0. They do not grant the right to use the name. This page explains when a program may use the name, so that two programs that both state that they comply with CEIL Portals can talk to each other when they use the same packager and the same ether.

Only ceil.dev publishes CEIL Portals and its versions. The versions are version 1 and those that come after it.

## Stating that a program complies with CEIL Portals

A program, a library or a device may state that it complies with CEIL Portals, with the version, as in "complies with CEIL Portals, version 1", if it does both of the following for that version:

- It does everything that this paradigm's README states about a frame once it is unpacked, for each side it acts as, visitor or host: the shape of the frame, the rules, the reserved names and the error codes.
- Its frames, once unpacked, pass the test cases of this repository for that version, unchanged, as described in the README's [Testing](README.md#testing) section.

How a frame is packed and how it is carried are not part of the claim. The paradigm covers the shape of a frame once it is unpacked, and a program may use any packager and any ether, one that ceil.dev provides or a custom one. The two ways of packing that the paradigm provides, as text and as bytes, the bytes in its test cases, and its way to carry frames over HTTP exist so that packagers and ethers from different authors can work together.

Sizes and times, and types of what is exposed, such as the space, are not part of the claim either. The README's [Out of scope](README.md#out-of-scope) section lists what the paradigm leaves to each library.

Any other wording that states that the program itself speaks the frames, such as that it supports or implements CEIL Portals, is compatible with it, or talks to programs that comply with it, is this claim too, and requires both conditions.

The claim does not require permission from ceil.dev and costs nothing. ceil.dev may ask to see the tests of a program that makes the claim, and may ask the program to withdraw the claim if it does not hold. ceil.dev does not check the programs of others and is not responsible for them. Its own libraries are held to this page too.

## A program that departs from the rules

A program that changes the frames, omits part of them, or adds something that the other side must understand, does so under its own name. It does not state that it complies with CEIL Portals, in these words or in others, and it does not call what it sends CEIL Portals frames. A modified copy of this paradigm also takes its own name, and states that it was modified.

## Other uses of the name

- Wording that promises nothing about the frames may be used freely, as in "a tool for CEIL Portals", "built on the CEIL Portals libraries" or "based on CEIL Portals, version 1, changed, not compatible".
- A modified copy of a portals library keeps the copyright line that its licence requires, states that it was modified, and does not present itself as ceil.dev's own.
- Using the name in the name of a product, a company, a package, a web address or an account, or in a logo, requires permission from ceil.dev first. To ask for it, open an issue in this repository.
