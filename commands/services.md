---
name: services
description: Add shared test store, rewarded ads, analytics, wallet, daily reward, offer, event, remote config and player profiling packages to an existing web game.
---

# /services [all|store|ads|analytics|wallet|liveops|remote-config|player-profile] [game]

Read and follow `skills/game-services/SKILL.md`. Identify the existing game, inspect its provider wiring and
preserve its catalog, save and telemetry identities. Set `genre` in its config from the game's design, never from its
title: ad, pack and coin numbers belong to a genre, and a genre without numbers shows no forced ads. Prepare its config and migrate its callers, then run:

`node <pluginRoot>/skills/game-services/install.mjs <gameDir> <config.json> all`

Replace `all` with the requested package or comma-separated subset. Build and play the game after adoption;
report real analytics read-back separately. Store and ads remain explicitly fake, with no live enablement.
