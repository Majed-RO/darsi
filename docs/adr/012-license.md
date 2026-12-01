# ADR 012: License the code under FSL-1.1-ALv2

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Darsi's code is public, so that anyone can see how it is built, learn from it and review it. At the same time, the developer wants to keep the option of running Darsi as a product, without someone else taking the code and offering the same service.

The usual open source licenses (MIT, Apache 2.0) allow exactly that. A fully closed repository would hide the engineering work. A "source available" license with no end date would keep the code restricted forever.

Teaching content is different from code. It is written by hand, reviewed text by text, and is the part of the project that would be easiest to copy and reuse as it is.

## Decision

- **The code is licensed under the Functional Source License, Version 1.1, with the Apache 2.0 future license (FSL-1.1-ALv2)**, in [`LICENSE`](../../LICENSE). Anyone may read, use, modify and redistribute it for any purpose **except a competing product or service**. Each release becomes available under the **Apache License 2.0 two years after it is published**.
- **Teaching content has its own license file in its folder: all rights reserved.** The code license doesn't cover it.
- **Releases are tagged** (`v0.1.0` and on), so the date when each version becomes Apache 2.0 is clear.

## Consequences

- The code can be read, run locally, studied and reused in non-competing work, and every version becomes fully open source after two years.
- FSL is not an OSI-approved open source license. Some companies and package registries treat it differently from MIT or Apache 2.0, and that is accepted.
- Outside contributions aren't expected at this stage. If they are accepted later, contributors must agree that their work is licensed the same way.
- Dependencies keep their own licenses. A dependency whose license conflicts with FSL can't be added.
- Reusing the teaching content needs written permission.
