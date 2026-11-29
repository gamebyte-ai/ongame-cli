# Menu icon motion comes only from the paid bar template

Board item i_t2690y3r. It follows the menu-icons skill (i_abn8cr2e, PR 167) and the server template that serves the
same three files (i_7dt35q9v, onGame PR 1508). Ruling c_dtnhhuzd on i_7dt35q9v: one gated copy. A component is
always gated, and one free plus one gated copy of it is a defect.

## What changes

1. `skills/menu-icons/shell/*.ts` is deleted. The plugin ships no motion code. `SKILL.md`'s rules and `check.mjs`
   stay.
2. `apply.mjs <gameDir> --template <file|->` writes `src/shell/partMotion.ts`, `partRoles.ts` and
   `tabIconMotion.ts` from a saved `template_get` result for `template:shell-bottom-nav`. Each file is the text
   between its block's fence lines, the same bytes onGame's own template test pins.
3. `check.mjs <gameDir> --template <file|->` compares each marked copy with the template's block. Without a
   template, or with one it cannot use, marked copies are named as not compared and the run exits 2. An uncompared
   copy is never a pass, as an unread file is never a pass.
4. `SKILL.md`, `/make-game`, the polish phase and `test/browser/README.md` say where the files come from and give
   the command.

## How the agent passes the result

The CLI already sends one tool call and prints its result as JSON: `ongame-cli tool-call <tool> -`. The plugin's
launcher passes its arguments to the CLI, so a skill can name it from the plugin root:

```sh
echo '{"key":"template:shell-bottom-nav"}' | <pluginRoot>/bin/ongame-launcher tool-call template_get - \
  | node <pluginRoot>/skills/menu-icons/apply.mjs <gameDir> --template -
```

The bytes go from the server to the game with no agent retyping them. A saved file works too: `--template <file>`.

Measured on 2026-11-29: with a paid session the CLI prints `{"template": {...}}` and exits 0. With a free session it
prints `{"template": null, "gated": true, "upgrade": {...}}` on stdout, `tool reported gated:true` on stderr, and
exits 1. So in the pipe above `apply.mjs` still reads the gated answer and names it.

## Refusals

A refusal writes nothing and exits 2. Its first line is `menu-icons: nothing written (<reason>): ...`. The reasons
are a fixed list, exported as `REASONS`:

| reason | when |
|---|---|
| `not-a-game` | the folder has no `src/` |
| `no-template` | no `--template`, a file that cannot be read, or empty input (a CLI that is not signed in prints nothing) |
| `bad-template` | not JSON, or not a `template_get` result |
| `gated` | `gated: true`: the plan does not include templates. The server's `upgrade.message` is printed |
| `rate-limited` | `gated: true` with `rateLimited: true` |
| `unknown-template` | `{ "template": null }` with no gate: the server has no such template |
| `wrong-template` | a template other than `template:shell-bottom-nav` |
| `no-blocks` | the template has no `src/shell/<file>` block, or a block does not start with the marker. A server older than onGame PR 1508 answers this way |
| `game-file` | a file of the game's own is in the way (unchanged from today) |

There is no fallback to a bundled copy, because none exists.

## Options weighed

- **Pin the template's block hashes in `check.mjs`.** No code ships, but every server change to the player fails
  every game until the plugin releases again. That is the race on i_er81020u: plugin main and server main served
  different players on 2026-11-29. Not chosen.
- **`apply.mjs` calls the CLI itself.** One command for the agent, but it ties the script to the CLI's install path
  and needs a fake CLI in every test. The pipe gives the same one line. Not chosen.
- **A saved result, file or pipe** (chosen). The template is the one source; the plugin holds no copy and no pin.

## Tests

- `test/menu-icons.test.mjs` runs `apply.mjs` and `check.mjs` against a stand-in template result: three small marked
  blocks with no player code. It covers every refusal reason, the pipe, and that the skill ships no `.ts` file.
- The 19 tests of the player itself need the player. They load it from a saved paid result named by
  `MENU_ICONS_TEMPLATE`, and are skipped without one, so CI skips them. A follow-up card in the onGame project moves
  them next to the template, where CI runs them.

## What free makers get

Nothing moves: `apply.mjs` names the gate and writes nothing. That matches the bar, which free makers do not get
either.
