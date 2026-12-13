[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Darius577/makefun-turn-based-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Darius577/makefun-turn-based-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An entry for [make.fun's "Make the best turn-based tactics game" bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

# 🔥 Emberline Tactics

A turn-based tactics game. Three ember-wardens hold the last beacon on the
ridge against four ash raiders. Defeat every raider before round 12.

## How to play

- **Click** a warden to select it. Blue tiles are its move; red rings mark
  enemies in range.
- **Click** a blue tile to move. **Click** an enemy once to preview the shot
  (hit % and damage), click again to fire.
- **Tab** cycles wardens · **E** ends the turn · **Esc** cancels · **M** mutes.

## The wardens

| Unit | HP | Move | Range | Dmg | Ability |
| --- | --- | --- | --- | --- | --- |
| Bram the Warden | 14 | 3 | 1 | 5 | **Bulwark** — the next hit against him is halved |
| Sable the Ranger | 9 | 3 | 3 | 3 | **Longshot** — next shot +2 dmg, +1 range, ignores cover |
| Ilya the Sparkkeeper | 9 | 3 | 2 | 2 | **Mend** — heal an adjacent ally for 5 HP |

## The raiders

- **Ash Raider** — 9 HP, melee, 3 dmg. Closes in and swings.
- **Cinder Thrower** — 7 HP, range 3, 2 dmg. Lobs burning cinders.

## Terrain

Forest hides a unit (−25% to be hit, −1 damage taken). Hills give +1 range
and +1 damage to the shooter. Roads cost half a move. Water blocks movement.
Standing next to the Ember Beacon gives +1 damage.

## Run it

```
node serve.ts        # then open http://localhost:8080
```

Plain static files — no build step, no network, no libraries. Sounds are
synthesised with WebAudio. `?seed=N` fixes the dice; `?shot=start|play|ability|end`
opens a scripted scene (used for the screenshots).
