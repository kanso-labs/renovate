// Global configuration for the kanso-labs self-hosted Renovate runner.
//
// This file is the single source of truth for which repositories Renovate
// manages and for the policy shared between them. Repository-level settings
// are merged on top of this, so anything specific to one repository belongs in
// that repository's own renovate.json instead.
//
// Validate changes before pushing:
//   npx --yes --package renovate -- renovate-config-validator --strict
//
// No file arguments: left bare, the validator discovers this file and
// renovate.json itself and checks each against the right schema, global
// against repository. Naming them explicitly validates both as global.
module.exports = {
  // Fallback policy for repositories that have no config of their own. A
  // repository that ships one replaces these values rather than merging with
  // them, so it should restate the presets it needs.
  //
  // `local>kanso-labs/.github:renovate-config` is the organization's shared
  // Renovate preset, and it comes after `config:recommended` because a later
  // preset wins a conflict with an earlier one. Listed first it would be
  // overridden by the very preset it exists to correct.
  //
  // Settings shared across the organization belong in that preset rather than
  // in this file, and almost nothing is left here that is not about running
  // the runner itself. A key written here reaches only `kanso-labs/.github` and
  // `kanso-labs/docs`, the two managed repositories with no config of their
  // own: the other fifteen ship one, that config is merged over this file, and
  // every one of them re-extends `config:recommended` — which reinstates
  // whatever was disabled here. Those fifteen extend the shared preset too,
  // which is the other half of the arrangement.
  //
  // `prConcurrentLimit`, `prHourlyLimit`, `rebaseWhen`, `recreateWhen` and the
  // automerge rule used to sit here as well, restated byte for byte in each of
  // the first five repositories. They are in the preset now, defined once.
  // Resist putting a new shared setting back here: it would look like policy
  // and apply to two repositories.
  //
  // A top-level `force` block would override them from this file instead, and
  // is deliberately not used: it is applied after a repository's own config,
  // so it would also take away that repository's ability to differ when it has
  // a reason to. The one `force` here is scoped to a single entry of
  // `repositories` below, where taking that ability away is the point.
  extends: [
    'config:recommended',
    'local>kanso-labs/.github:renovate-config',
  ],

  // GitHub Packages serves `@kanso-labs/daily-core`, which is private, so a
  // repository whose `.npmrc` sends the `@kanso-labs` scope there has Renovate
  // reading that registry too: to look a version up, and to rebuild the lock
  // file around it. `react-native-daily` is the first, once it installs the
  // package. GitHub Packages' npm registry takes no fine-grained token and not
  // the application token renovate.yaml mints, so the workflow hands over a
  // classic personal access token with `read:packages` and nothing else.
  //
  // The rule is added only while that secret is set. Without it a run reads
  // every other registry as it always has, and only a lookup on GitHub
  // Packages fails, in the repository that asked for one.
  hostRules: process.env.RENOVATE_PACKAGES_TOKEN
    ? [
        {
          hostType: 'npm',
          matchHost: 'npm.pkg.github.com',
          token: process.env.RENOVATE_PACKAGES_TOKEN,
        },
      ]
    : [],

  // Deliberately no gitAuthor or username. Renovate discovers both from an
  // application token by asking GitHub which app the token belongs to, and
  // `platformCommit` — which defaults to enabling itself for application
  // tokens — makes GitHub set the commit author regardless of what is
  // configured here. Setting either one hides that rather than changing it.

  // Refreshing every lock file on a fixed cadence catches what a dependency
  // bump never reaches. A lock file pins the whole resolved tree, so a
  // transitive dependency can sit stale indefinitely while every direct
  // dependency in the manifest is current.
  //
  // Daily, in the three hours after midnight, rather than the default
  // `before 4am on monday`. A stale transitive pin survives a day at worst
  // instead of a week, and a refresh that breaks a build surfaces the next
  // morning rather than the following Monday.
  //
  // The minutes field has to be `*`. Renovate schedules are windows with
  // one-hour granularity rather than points in time, so `0 0 * * *` is
  // rejected outright and `* 0-2 * * *` is the whole 00:00-02:59 window, read
  // in the `timezone` set below rather than in UTC.
  //
  // The width is delay tolerance, not extra chances to run. The window lands
  // at 03:00-05:59 UTC, where the `0 */3 * * *` cron in renovate.yaml fires
  // once, at 03:00. GitHub delays scheduled workflows under load and load
  // peaks at the top of the hour, so the two extra hours are what absorb that
  // delay: just under three hours of it, against the 59 minutes a
  // single-hour window would allow. A delay past the window skips the day.
  //
  // This is one pull request, not one a day. Renovate keeps a single
  // `lock-file-maintenance` branch and refreshes it in place. `recreateWhen`
  // is `always` in the shared preset, so closing it unmerged brings it back
  // tomorrow rather than next week.
  lockFileMaintenance: {
    enabled: true,
    schedule: ['* 0-2 * * *'],
  },

  // Repositories opt in by being listed here, not by merging an onboarding PR.
  onboarding: false,
  platform: 'github',

  // Adding or removing a repository is a reviewable change to this list.
  //
  // Every entry has to exist. A name Renovate cannot resolve fails the whole
  // run with `platform-unknown-error` — not just that repository — so deleting
  // a repository without deleting it here stops updates everywhere. Renaming
  // one does the same thing.
  //
  // renovate.yaml reads this list as text to check a dispatch's `repository`
  // input against it, so keep one single-quoted name per line with a trailing
  // comma, or, for an entry that carries settings of its own, an object whose
  // `repository:` line is written the same way at the next indent. Another
  // layout makes every such request fail rather than pass.
  repositories: [
    'kanso-labs/.github',
    'kanso-labs/actions',
    'kanso-labs/actions-runners',
    // kanso-labs/brand takes no commit the owner has not approved, and a
    // merge to its main is one. Renovate opens its pull requests as usual, but
    // none of them automerges.
    //
    // A plain `automerge: false` cannot do that from here. brand ships its
    // own `.github/renovate.json`, which extends the shared preset, and the
    // preset's rule automerging minors, patches and lock file maintenance is a
    // package rule: package rules are applied per update, after every
    // top-level value, so it would win over this file and over brand's own
    // top level alike. Brand's config is the place that could restate it, and
    // a change there is itself a commit to approve.
    //
    // `force` is what wins. `mergeChildConfig` spreads it over the result of
    // every merge, the application of each package rule included, so nothing
    // a preset or brand's own config says can turn automerge back on. Set on
    // this entry rather than at the top level, it reaches brand alone, which
    // leaves every other repository free to differ as the comment at the top
    // of this file asks. It also keeps brand's pull requests from merging
    // themselves through GitHub's native auto-merge, which Renovate only turns
    // on for an update it would automerge.
    //
    // Lift it only on the owner's say-so, by putting the plain name back.
    {
      force: {
        automerge: false,
        commitMessageSuffix: '[probe automerge={{automerge}}]',
      },
      repository: 'kanso-labs/brand',
    },
    'kanso-labs/daily',
    'kanso-labs/daily-core',
    'kanso-labs/design',
    'kanso-labs/docs',
    'kanso-labs/home-assistant-applications',
    'kanso-labs/home-assistant-robot-vacuum-map',
    {
      force: {
        commitMessageSuffix: '[probe automerge={{automerge}}]',
      },
      repository: 'kanso-labs/kanso-labs.github.io',
    },
    'kanso-labs/kanso-ui',
    'kanso-labs/kanso-ui-core',
    'kanso-labs/react-native-daily',
    'kanso-labs/react-native-kanso-ui',
    'kanso-labs/renovate',
    'kanso-labs/unplugin-style-dictionary',
  ],

  // Required alongside `onboarding: false`, otherwise repositories without a
  // renovate.json are skipped instead of picking up the defaults above.
  requireConfig: 'optional',
  timezone: 'America/Sao_Paulo',
};

// A run narrowed to one repository, as renovate.yaml's `repository` input and
// the `@renovate` comment commands ask for, keeps that repository's entry
// rather than replacing the list. Setting RENOVATE_REPOSITORIES would replace
// it with a bare name, and a bare name carries none of the settings an object
// entry holds: kanso-labs/brand, narrowed that way, would lose the `force` that
// keeps it from automerging, on exactly the runs its own comment commands
// start. So renovate.yaml hands over the name it checked, and the list filters
// itself here.
//
// The list above stays a literal, because renovate.yaml reads it as text.
// A name that matches nothing stops the run instead of running none: the
// workflow has already checked it against the same list, so an empty result
// means the two have drifted apart.
const onlyRepository = process.env.RENOVATE_ONLY_REPOSITORY;
if (onlyRepository) {
  module.exports.repositories = module.exports.repositories.filter(
    (entry) =>
      (typeof entry === 'string' ? entry : entry.repository) ===
      onlyRepository,
  );
  if (module.exports.repositories.length === 0) {
    throw new Error(
      `RENOVATE_ONLY_REPOSITORY names ${onlyRepository}, which is not in the repositories list`,
    );
  }
}
