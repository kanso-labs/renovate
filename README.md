# renovate

Self-hosted [Renovate](https://docs.renovatebot.com) runner for the `kanso-labs`
organization. One scheduled workflow in this repository keeps dependencies up to
date across every repository listed in [`config.js`](config.js) — there is no
Mend Renovate App installation and no per-repository bot to configure. (The
organization's own GitHub App does appear below, but only as the credential the
runner authenticates with — it does not run Renovate.)

## How it works

[`.github/workflows/renovate.yaml`](.github/workflows/renovate.yaml) runs every
three hours. It checks this repository out (only to read `config.js`), mints a
GitHub App installation token, then runs Renovate against each managed
repository with it. Everything Renovate does — branches, PRs, the occasional
config-warning issue — happens in the managed repositories, not here.

The three-hour cadence matters for more than freshness: ticking the rebase
checkbox in a PR body only takes effect on the next run, so a daily schedule
would mean waiting up to a day for a manual retry or rebase.

> [!NOTE]
> There is no Dependency Dashboard issue. `config:recommended` turns one on and
> the organization's shared preset turns it back off, because nothing here ever
> holds an update back: `prConcurrentLimit` and `prHourlyLimit` are both 0 and
> `recreateWhen` is `always`, so every pending update is already an open PR and
> the dashboard would do nothing but restate them. `react-native-daily` is the
> exception: each push to one of its pull requests builds Android on a
> self-hosted runner, so its own config keeps one Renovate branch open at a
> time, and its other updates wait unlisted until that one merges. See
> [Configuration layout](#configuration-layout) for why it lives in the preset
> rather than in `config.js`.

## Comment commands

Renovate has none of its own, so
[`.github/workflows/renovate-command.yaml`](.github/workflows/renovate-command.yaml)
adds them for this repository, giving `@renovate rebase` the behaviour
`@dependabot rebase` has:

| Comment | Effect |
| --- | --- |
| `@renovate rebase`, `@renovate retry`, `@renovate recreate` | Ticks this PR's rebase checkbox, then starts a run on this repository |
| `@renovate run` | Starts a run on this repository without touching the PR |

Nothing here reimplements rebasing. The workflow makes the same edit to the PR
body that clicking Renovate's own rebase checkbox makes, then dispatches the
scheduled workflow so the tick is read within about a minute instead of at the
next three-hourly run — which is the whole reason to bother, since ticking the
box by hand already worked.

The dispatch sets the workflow's `repository` input to the repository the
comment was typed in, so a command runs Renovate there alone rather than on
every managed repository. That repository has to be listed in
[`config.js`](config.js), or the run stops at its first check. A narrowed run
shares the schedule's concurrency group, with the cost described under
[Running it manually](#running-it-manually).

The mention has to open a line, and the author needs write access. The logic
lives in
[`kanso-labs/actions`](https://github.com/kanso-labs/actions#_renovate-commandyaml)
so the other managed repositories can adopt it with a caller of their own, and
most of them have.

> [!NOTE]
> Only the copy of that workflow on `main` runs, because `issue_comment` is a
> repository-level event. Editing it on a branch and commenting on that
> branch's own PR tests nothing.

## Configuration layout

Renovate reads configuration from three places, and the distinction is easy to
get wrong:

| File | Scope | Holds |
| --- | --- | --- |
| [`config.js`](config.js) | The runner (global) | Which repositories to manage, and the defaults for those that configure nothing themselves |
| [`renovate-config.json` in `kanso-labs/.github`](https://github.com/kanso-labs/.github/blob/main/renovate-config.json) | The organization | Settings that have to hold in every managed repository |
| [`renovate.json`](renovate.json) | This repository only | How this repository's own workflows get updated |

A managed repository may also ship its own config, usually
`.github/renovate.json`, and fifteen of the seventeen do. That file is merged over the
defaults in `config.js`, and for list-valued settings such as `extends` it
**replaces** rather than appends — so a repository with its own config should
restate the presets it needs (`config:recommended` in particular) instead of
assuming it inherits them.

So a setting in `config.js` is a **default**, not a policy: it reaches only the
repositories that ship no config, which today are `kanso-labs/.github` and
`kanso-labs/docs`.

Anything that has to hold everywhere goes in the organization's shared preset,
[`renovate-config.json` in `kanso-labs/.github`](https://github.com/kanso-labs/.github/blob/main/renovate-config.json),
referenced as `local>kanso-labs/.github:renovate-config`. Both `config.js` and
each repository's own config extend it, after `config:recommended` so that its
values win — the first reference covers the repositories shipping no config,
the second covers the fifteen that do.

| Where the setting lives | Reaches |
| --- | --- |
| `config.js` | Repositories with no config of their own |
| `local>kanso-labs/.github:renovate-config` | Every repository, via both references above |
| A repository's own config | That repository, overriding both |

`config.js` also has a `force` block available, which would override the
repositories from here instead. At the top level it is deliberately unused: it
is applied after a repository's own config, so it would remove that
repository's ability to ask for something different when it has a reason to.
The one exception is scoped to a single repository: `kanso-labs/brand`'s entry
in `repositories` forces `automerge: false`, because brand takes no commit the
owner has not approved. Its pull requests are opened as usual and wait for
the owner, even for the minors, patches and lock file maintenance the shared
preset automerges everywhere else.

Because `config.js` sets `onboarding: false` with `requireConfig: 'optional'`, a
repository does not need any config file of its own and will never receive an
onboarding PR. Listing it in `config.js` is the whole opt-in.

## Adding or removing a managed repository

Edit the `repositories` array in [`config.js`](config.js) and open a PR. The list
lives in git precisely so that granting Renovate write access to a new
repository is reviewable and shows up in `git log`.

Removing one is not optional housekeeping. Renovate fails the entire run with
`platform-unknown-error` when it cannot resolve a name in that list, so a
repository deleted or renamed on GitHub and left here stops dependency updates
in every other repository too.

Currently managed:

- `kanso-labs/.github` — the organization's community files and shared preset;
  only its workflows' pins on `kanso-labs/actions` are updated
- `kanso-labs/actions` — the shared workflows and actions; listing it is
  also what keeps its own self-reference current
- `kanso-labs/actions-runners` — the organization's self-hosted runners
- `kanso-labs/brand` — the brand's assets, shown at design.kansolabs.org/brand;
  nothing automerges, because every commit there waits for the owner's approval
- `kanso-labs/daily`
- `kanso-labs/daily-core`
- `kanso-labs/design` — the design.kansolabs.org design system site
- `kanso-labs/docs` — the Mintlify site; only its workflows' pins are updated
- `kanso-labs/home-assistant-applications`
- `kanso-labs/home-assistant-robot-vacuum-map`
- `kanso-labs/kanso-labs.github.io` — the kansolabs.org home page
- `kanso-labs/kanso-ui`
- `kanso-labs/kanso-ui-core`
- `kanso-labs/react-native-daily`
- `kanso-labs/react-native-kanso-ui`
- `kanso-labs/renovate` — this repository, so the workflow's own action pins stay
  current
- `kanso-labs/unplugin-style-dictionary`

`kanso-ui` and `unplugin-style-dictionary` moved here from Dependabot, so that
dependency policy is written once rather than in each of them. Both carry their
own `renovate.json` holding the package grouping that was in their
`dependabot.yml`, and `react-native-kanso-ui` and `kanso-ui-core` started out on
Renovate with one of their own. None of them should get a `.github/dependabot.yml` back: the two bots
would open competing pull requests for the same upgrades.

Every repository that pins
[`kanso-labs/actions`](https://github.com/kanso-labs/actions) has
to be listed here as well. Those pins are exact tags, and Renovate is the only
thing that bumps them — an unlisted consumer silently stays on whatever version
it was written with.

## Authentication

Renovate authenticates as the organization's
[`kanso-labs` GitHub App](https://github.com/organizations/kanso-labs/settings/apps/kanso-labs),
which is installed on every repository in the organization. The workflow mints
an installation token per run via
[`actions/create-github-app-token`](https://github.com/actions/create-github-app-token);
that token expires after an hour and is revoked when the job ends, so no
long-lived credential with write access to every managed repository is stored
anywhere.

| Secret | Purpose |
| --- | --- |
| `RENOVATE_CLIENT_ID` | The app's client ID, from its settings page |
| `RENOVATE_PRIVATE_KEY` | A private key generated for the app and held nowhere else, so deleting a key another workflow uses never stops Renovate |
| `GH_PACKAGES_TOKEN` | A classic personal access token with `read:packages` alone, for the `@kanso-labs` packages on GitHub Packages, whose npm registry takes no fine-grained token; without it every other registry is read as before |

The workflow's own `GITHUB_TOKEN` is deliberately limited to `contents: read`;
Renovate never uses it.

The app needs these permissions, and each one is load-bearing:

| Permission | Needed for |
| --- | --- |
| Contents: write | Pushing update branches |
| Pull requests: write | Opening and updating the PRs |
| Issues: write | The config-warning issue raised when a managed repository's config is invalid |
| Workflows: write | Editing files under `.github/workflows/` |
| Metadata: read | Mandatory for every app |

> [!IMPORTANT]
> Workflows: write is the one that is easy to miss and the one this repository
> most depends on. Without it GitHub rejects any push touching
> `.github/workflows/`, so the action-pin bumps in this repository and in
> `kanso-labs/actions` fail while every other update keeps working — a
> partial outage rather than an obvious one.

Authenticating as an app also changes how commits are made, which is worth
knowing before anyone tries to configure it. Renovate's `platformCommit` turns
itself on for application tokens, so commits are created through GitHub's API
rather than by `git`. Two consequences follow: they arrive **signed**, showing
as Verified, and **GitHub decides the author** — `kanso-labs[bot]`, at the
`users.noreply.github.com` address that links the commit back to the app.

That is why `config.js` sets neither `gitAuthor` nor `username`. Renovate asks
GitHub which app the token belongs to and derives both, and a `gitAuthor` set
here would be silently ignored by the commit path anyway. Pointing it at an
address on an owned domain costs the signature and the attribution, and buys
nothing.

## Running it manually

Use the **Renovate** workflow's *Run workflow* button, or:

```bash
gh workflow run renovate.yaml --repo kanso-labs/renovate
```

Three inputs are available. `logLevel` raises verbosity to `debug` when a lookup
misbehaves, and `dryRun` runs without writing anything:

```bash
gh workflow run renovate.yaml --repo kanso-labs/renovate -f dryRun=full -f logLevel=debug
```

`extract` only scans for dependencies, `lookup` also resolves available updates,
and `full` goes all the way through PR planning while logging instead of
writing. Use `full` when changing `config.js`, so the effect on all managed
repositories is visible before it is real.

`repository` narrows the run to one repository, which has to be listed in
`config.js`, and fails the run on any other name; left empty, as it is on the
schedule, the run covers all of them. It shares the schedule's concurrency
group, so it never overlaps a full run, at a price: GitHub keeps one waiting run
per group, so a narrowed run queued behind a running one replaces a scheduled
run already waiting there, and the full run comes at the next schedule:

```bash
gh workflow run renovate.yaml --repo kanso-labs/renovate -f repository=kanso-labs/daily-core
```

## Validating changes locally

A malformed config file stops updates everywhere without an obvious error, so
[`.github/workflows/validate.yaml`](.github/workflows/validate.yaml) validates
it on every PR. Locally:

```bash
npx --yes --package renovate -- renovate-config-validator --strict
```

```bash
actionlint
```

Pass the validator no file arguments, which is how CI invokes it. Left bare it
discovers `config.js` and `renovate.json` itself and checks each against the
right schema, global against repository; naming them explicitly validates both
as global instead.

Two things the workflow does are not reproduced above. It lints through the
`lint-workflows` action in
[`kanso-labs/actions`](https://github.com/kanso-labs/actions)
rather than a local `actionlint` binary, so the actionlint pin lives once for
the whole organization; and a separate `Dry run Renovate` job runs the pinned
`renovatebot/github-action` against this repository alone, which is what
exercises a bump to it before the scheduled workflow runs the new version
against every managed repository.

## Action pinning

Actions here are pinned to release tags, `actions/checkout@v7.0.1`, which is the
convention across every `kanso-labs` repository.

This repository used to pin commit SHAs instead, via
`helpers:pinGitHubActionDigests`. That was dropped deliberately, to have one
convention rather than two, and it is worth being clear about what it cost:
a tag can be moved by whoever controls the action, and this repository's
GitHub App token can write to every managed repository — so a hijacked tag on a
third-party action is more expensive here than anywhere else in the
organization. `renovatebot/github-action` is the one that matters.

Restoring digests here alone is a two-line change: add
`helpers:pinGitHubActionDigests` back to [`renovate.json`](renovate.json) and
let Renovate rewrite the pins.
