# Darsi (دَرْسي)

[![CI](https://github.com/Majed-RO/darsi/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Majed-RO/darsi/actions/workflows/ci.yml)

Darsi is an Arabic, mobile-first learning and practice platform for school students in Palestine. It finds which skills a student is missing, gives them practice with feedback that explains their mistake, and keeps working when the connection drops.

<table>
  <tr>
    <td><img src="docs/images/subject.png" width="200" alt="A subject's screen in Arabic: one skill mastered, and the next step suggested with its reason"></td>
    <td><img src="docs/images/feedback.png" width="200" alt="A practice question after a wrong answer: a message about the likely mistake, and Darsi's own number keypad for another try"></td>
    <td><img src="docs/images/solution.png" width="200" alt="The same question after a second wrong answer: the right answer and the worked solution, step by step"></td>
  </tr>
  <tr>
    <td width="33%">What the student knows, and what to do next</td>
    <td width="33%">A message about the likely mistake, then another try</td>
    <td width="33%">The worked solution after two wrong tries</td>
  </tr>
</table>

The screenshots show the sample content in this repository and an invented student.

## Highlights

- **Works offline.** Answers are saved on the phone, sent when the connection returns, and checked again by the server. An answer sent twice is stored once.
- **Adapts with clear rules.** Darsi finds where a student should start, recognises common mistakes, and suggests the next step with its reason. The rules are plain, tested code, with no AI while students use the app.
- **Arabic first.** The screens run right to left, and math is drawn as in Arabic school books, negative numbers included.
- **Private by design.** Students need no email or phone number, each teacher reaches only their own classes, and deleting a student removes all their data: from the server at once, and from a phone the next time Darsi opens there online.
- **Tested.** About 2,000 automated tests, including offline journeys in a real browser, run before a change is merged.

## Status

Darsi is a working prototype. It isn't open to the public, and there's no public demo.

**Students can:**

- sign in with a personal code and a PIN they choose, with no email or phone number
- answer a few questions that find where to start in a unit, and skip what they already know
- read short lessons and practise in rounds of five questions, with hints, messages about common mistakes and worked solutions
- see which skills they've mastered and one suggested next step, with its reason; no skill is ever locked
- review a skill a week after mastering it
- do all of this offline once they've signed in and the app is saved on the phone; answers wait there and are sent when the connection returns

**Teachers can** create classes, add a subject and students, hand each student their code and a one-time PIN, reset a PIN, and delete a student with all their data (a phone that's offline removes its copy once Darsi opens there online).

**Known limitations:**

- Teachers can't see their students' progress yet.
- The real content covers one unit of grade 7 math. This repository has only a small sample.
- Answers are whole numbers or choices: no fractions, decimals or written answers.
- Signing in and the first opening need a connection.
- A 4-digit PIN is weak. Wrong PINs lock the student out for a while, but wrong sign-in codes have no limit yet ([ADR 005](docs/adr/005-student-sign-in.md)).
- There's no error tracking: a problem on a student's phone is known only if someone reports it.
- It has been tried on an Android phone and an emulator, not yet on an iPhone.

## Architecture

Darsi is one Next.js application. Its top-level folders are layers, with strict rules about what each may import:

| Layer | What it holds | May import |
|---|---|---|
| `app/` | Thin routes and screens | `server/`, `client/`, `ui/`, `domain/` |
| `server/` | Use cases and the database | `domain/`, the content |
| `client/` | The phone's store and sync, in the browser only | `domain/`, the content |
| `ui/` | Shared components | `domain/` |
| `domain/` | Pure rules, shared by the phone and the server | No other layer |
| The content | Lessons and question templates, as files | Types from `domain/` |

The phone checks an answer, and later the server checks it again. Both run the same code from `domain/`, which has no database, network, clock or randomness of its own. ESLint enforces these rules, and the rules have their own tests ([ADR 002](docs/adr/002-modular-monolith-with-a-pure-domain-layer.md)).

Some decisions worth reading:

- [Content as files](docs/adr/007-content-as-files.md): lessons and question templates are checked and compiled when the app is built.
- [Limited offline](docs/adr/013-limited-offline.md): the service worker, the phone's store and how updates arrive.
- [Immutable attempts and the sync](docs/adr/015-immutable-attempts-and-the-sync.md): an answer is stored once and never changes, and a suspicious one is flagged, not dropped.
- [Mastery and the learning path](docs/adr/016-mastery-and-the-learning-path.md): worked out from a student's answers with clear rules, with no statistical model or AI.
- [Tenant isolation](docs/adr/006-tenant-isolation-by-app-level-scoping.md): each teacher reaches only their own workspace, and every use case has a test that proves it.
- [Digits and negative numbers](docs/adr/011-digits-and-negative-numbers.md): math drawn right to left, as in Arabic school books.

All of them are in [docs/adr/](docs/adr/README.md).

**Stack:** Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Prisma, PostgreSQL (Neon), Zod, Clerk (teachers only), Serwist, Vitest, Playwright, GitHub Actions and Vercel.

## Running it locally

You need Node 24, pnpm, Docker, and a free [Clerk](https://clerk.com) application for the teacher's sign-in.

1. In Clerk's dashboard, create a user with your own email address. Darsi has no sign-up page.
2. Install the packages and start the database:

   ```bash
   pnpm install
   docker compose up -d
   cp .env.example .env.local
   ```

3. In `.env.local`, fill in Clerk's two development keys, and put your email in `TEACHER_EMAILS`.
4. Create the tables and start the app:

   ```bash
   pnpm db:migrate
   pnpm dev
   ```

Open http://localhost:3000/teacher and sign in, create a class, add math and a student, then sign in as that student at http://localhost:3000/sign-in with the code and PIN you were shown.

Offline practice works only in a production build: `pnpm build`, then `pnpm start`.

### Content

The app runs on [content-sample/](content-sample/), a small set written for this repository. The real content is kept outside it. To use another content folder, set `CONTENT_DIR` to its path inside the project; [ADR 007](docs/adr/007-content-as-files.md) describes the format. While `pnpm dev` runs, http://localhost:3000/dev/templates shows every lesson and question template with examples.

## Testing

| Layer | What it covers | Command |
|---|---|---|
| Static checks | Types, code style and the architecture rules | `pnpm typecheck`, `pnpm lint` |
| Unit | The rules in `domain/`, many of them with random inputs, and components | `pnpm test` |
| Content | Every question template, on 2,000 generated questions each | `pnpm test:content` |
| Integration | Use cases on a real PostgreSQL database, including isolation between teachers | `pnpm test:int` |
| End to end | Students' and teachers' journeys in a browser, offline ones and accessibility checks included | `pnpm test:e2e` |

The integration and end-to-end tests need the local database. The end-to-end tests also need the Clerk keys and, once, `pnpm exec playwright install chromium`; they create their own test users in your Clerk development instance. They start the app themselves on port 3000, so stop `pnpm dev` or `pnpm start` first.

## How the project is run

- Changes go through pull requests with [conventional](https://www.conventionalcommits.org) titles, one feature each.
- CI runs the static checks and the unit, integration and end-to-end tests on every pull request, and CodeQL scans the code. Pull requests from forks skip the end-to-end tests, which need Clerk's keys.
- [CodeRabbit](https://coderabbit.ai) reviews the features, and its findings are fixed or answered before the merge.
- Technical decisions are recorded as ADRs in the pull request that first implements them.
- Security problems are reported privately, as [SECURITY.md](SECURITY.md) explains.

## How this was built

Darsi is built by one developer, [Majed-RO](https://github.com/Majed-RO), with an AI assistant as a pair programmer.

- **The developer** chose the problem and set the scope, made the product and technical decisions, reviews the code and the teaching content, tries the app on a phone, and merges every pull request.
- **The assistant** wrote much of the code, the tests and the documentation under that direction, proposed options for many of the decisions, and drafted the teaching content.

The decisions were planned in private documents, and the technical ones are recorded in the public ADRs.

Students never interact with AI in the app, and nothing about them is sent to one. A person reviews all teaching content before students see it.

## License

The code is under the [Functional Source License 1.1, with Apache 2.0 as its future license](LICENSE) (FSL-1.1-ALv2). You may read, use, change and share it for any purpose except a commercial product or service that competes with Darsi. Each version also becomes available under Apache 2.0 two years after it's published.

The teaching content in `content-sample/` isn't covered by that license: [all rights are reserved](content-sample/LICENSE.md).
