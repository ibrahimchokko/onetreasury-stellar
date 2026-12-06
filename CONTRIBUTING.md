# Contributing to OneTreasury

Thanks for helping. A few rules keep things smooth:

1. **Pick an issue** and comment to ask for assignment before starting. Unassigned PRs may be closed.
2. **Branch** from `main`: `feat/<short-name>` or `fix/<short-name>`.
3. **Test everything.**
   - Contract: `cargo test` must pass; add tests in `contracts/treasury/src/test.rs` for new behaviour.
   - App: `cd app && npm run typecheck && npm test && npm run build`.
   - If you change the contract's interface, rebuild (`stellar contract build`) and regenerate the bindings (`cd app && npm run bindings`).
   - Optional: run the live suite against testnet (see README → Testing).
4. **Format**: `cargo fmt` and `cargo clippy --all-targets -- -D warnings` must pass (CI checks both).
5. **PR description**: what changed, why, how you tested it, and `Closes #<issue>`.
6. Keep PRs focused. No unrelated reformatting. Low-effort or untested AI-generated PRs will be closed.

By contributing you agree your work is licensed under the MIT License.
