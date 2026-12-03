# Changelog

## [0.5.0](https://github.com/kingsleydon/paseo-plugins/compare/recap-v0.4.0...recap-v0.5.0) (2026-12-03)


### Features

* improve registry listings with icons and Simplified Chinese ([#40](https://github.com/kingsleydon/paseo-plugins/issues/40)) ([b8c2f9d](https://github.com/kingsleydon/paseo-plugins/commit/b8c2f9d1ae30a30f7929051ad68c923d19592d8e))
* **recap:** add French, Japanese, Korean, Portuguese, Russian, and Arabic localization ([#41](https://github.com/kingsleydon/paseo-plugins/issues/41)) ([baa682d](https://github.com/kingsleydon/paseo-plugins/commit/baa682d017f7ff90c21f748c5a795377aab21441))

## [0.4.0](https://github.com/kingsleydon/paseo-plugins/compare/recap-v0.3.0...recap-v0.4.0) (2026-12-03)


### Features

* **recap:** add Simplified Chinese localization ([#37](https://github.com/kingsleydon/paseo-plugins/issues/37)) ([cfa3824](https://github.com/kingsleydon/paseo-plugins/commit/cfa38246d7b1a92b264ffc35f1ad7bab9ba9f410))
* **recap:** add Spanish localization ([#33](https://github.com/kingsleydon/paseo-plugins/issues/33)) ([a4c66b8](https://github.com/kingsleydon/paseo-plugins/commit/a4c66b86604bf3e59fe3f911fe2aeb8ef4d41d99))
* **recap:** choose recap language and writing style ([#38](https://github.com/kingsleydon/paseo-plugins/issues/38)) ([b9878bc](https://github.com/kingsleydon/paseo-plugins/commit/b9878bc8f431767e6f1e99bfb5d52ed2b52044aa))

## [0.3.0](https://github.com/kingsleydon/paseo-plugins/compare/recap-v0.2.5...recap-v0.3.0) (2026-11-26)


### Features

* **recap:** update to Paseo plugin SDK 0.17 ([#31](https://github.com/kingsleydon/paseo-plugins/issues/31)) ([3015bed](https://github.com/kingsleydon/paseo-plugins/commit/3015bed8ed322d6eb169c7f7783aa2cbe92605aa))

## [0.2.5](https://github.com/kingsleydon/paseo-plugins/compare/recap-v0.2.4...recap-v0.2.5) (2026-10-27)


### Bug Fixes

* **recap:** read the conversation when a recap runs ([#23](https://github.com/kingsleydon/paseo-plugins/issues/23)) ([e656993](https://github.com/kingsleydon/paseo-plugins/commit/e656993cc084536c5864edef2e7c26c77a1ad7ab))

## [0.2.4](https://github.com/kingsleydon/paseo-plugins/compare/v0.2.3...recap-v0.2.4) (2026-10-20)

### Bug Fixes

* Support the opencode 2.x CLI, which removed `run --pure` and `--dir` ([#19](https://github.com/kingsleydon/paseo-plugins/pull/19))

### Miscellaneous Chores

* Move to `plugins/recap` in the paseo-plugins monorepo; tags are now `recap-v<version>` ([#15](https://github.com/kingsleydon/paseo-plugins/pull/15))

## [0.2.3](https://github.com/kingsleydon/paseo-plugins/compare/v0.2.2...v0.2.3) (2026-10-12)

### Bug Fixes

* Load on iOS and Android: no class syntax in client code ([#14](https://github.com/kingsleydon/paseo-plugins/pull/14))

## [0.2.2](https://github.com/kingsleydon/paseo-plugins/compare/v0.2.1...v0.2.2) (2026-10-12)

### Documentation

* The overview says that short error messages from recent turns reach the recap model ([#13](https://github.com/kingsleydon/paseo-plugins/pull/13))

## [0.2.1](https://github.com/kingsleydon/paseo-plugins/compare/v0.2.0...v0.2.1) (2026-10-12)

### Miscellaneous Chores

* Clean up code and add listing metadata (description, author) ([#12](https://github.com/kingsleydon/paseo-plugins/pull/12))

## [0.2.0](https://github.com/kingsleydon/paseo-plugins/releases/tag/v0.2.0) (2026-10-12)

### Features

* Pick recap models the way Paseo's metadata generation does ([#9](https://github.com/kingsleydon/paseo-plugins/pull/9))

### Miscellaneous Chores

* Publish to npm with trusted publishing (OIDC) ([#8](https://github.com/kingsleydon/paseo-plugins/pull/8), [#10](https://github.com/kingsleydon/paseo-plugins/pull/10))

## 0.1.0 (2026-10-12)

### Features

* Recaps that behave and look like Claude Code's: conversation line, pill, card, and typed settings ([#1](https://github.com/kingsleydon/paseo-plugins/pull/1))
* Store overview; the command is now `/paseo-recap` ([#3](https://github.com/kingsleydon/paseo-plugins/pull/3))
* First npm release ([#7](https://github.com/kingsleydon/paseo-plugins/pull/7))

### Bug Fixes

* Install from GitHub: import Paseo types from the plugin SDK ([#2](https://github.com/kingsleydon/paseo-plugins/pull/2))
* Clipped recap card and a quieter Regenerate ([#4](https://github.com/kingsleydon/paseo-plugins/pull/4))
* Clipped spinner in the Recap pill ([#6](https://github.com/kingsleydon/paseo-plugins/pull/6))

### Documentation

* The overview explains model fallback and OpenCode session cleanup ([#5](https://github.com/kingsleydon/paseo-plugins/pull/5))
