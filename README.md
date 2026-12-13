# Zelda: A Link to the Past Co-op Kit

## Overview

A cooperative multiplayer kit for The Legend of Zelda: A Link to the Past (SNES, USA v1.0) that enables 2 to 4 players to explore Hyrule and the Dark World together. The kit provides an original session adapter for coordinating party membership, dungeon completion tracking, shared item collection, health management, rupee and key economy, and region progression across a cooperative adventure session.

## Requirements

- The Legend of Zelda: A Link to the Past USA v1.0 ROM (player-owned, not included)
- A SNES emulator or recontracted PC port with multiplayer support (such as higan/SNES9x+, bsnes, or the snesrev/zelda3 reimplementation)
- Node.js 24.10 or later for running tests and kit checks
- A Windows, Linux, or macOS machine capable of running the emulator or port
- A local network or VPN for multiplayer sessions, or port forwarding for internet play

## Setup

1. Clone this repository and navigate into the kit directory.
2. Install Node.js 24.10 or later if not already present.
3. Run `node --test` to verify the session adapter tests pass.
4. Run `node tools/check-kit.mjs` to validate the kit structure.
5. Install your chosen SNES emulator or PC port separately following its own documentation. This kit provides the session coordination layer, not the game engine itself.
6. Place your own A Link to the Past USA v1.0 ROM in the emulator game folder as instructed by that project.

## Play

1. One player starts a host session. The session adapter assigns them as host.
2. Other players join using the host address and session credentials.
3. Up to 4 players can be in a party at once. Each player controls a Link exploring Hyrule and the Dark World.
4. Dungeons are tracked as a party. When any player completes a dungeon, it counts for the whole party.
5. Boss defeats within dungeons are also tracked. Each boss must be defeated before the dungeon is marked complete.
6. Items (sword, shield, bow, hookshot, etc.) are shared. When any player collects an item, it becomes available to all.
7. Each player has independent health (starting at 3 hearts), rupees, and keys.
8. Players can move between regions independently. The current region is tracked for coordination.
9. When all players are ready, the host can advance the party to the next phase.
10. If the host disconnects, the first remaining player is automatically promoted to host.
11. Players who disconnect and reconnect retain their health, rupees, keys, and region.

## Troubleshooting

- If a player cannot join, verify the session is active and the party has not reached its capacity of 4.
- If a dungeon cannot be completed, confirm the dungeon name is one of the supported identifiers.
- If an item cannot be collected, confirm the item name is one of the supported types.
- If health tracking seems wrong, verify damage amounts are positive numbers.
- If tests fail, confirm you are running Node.js 24.10 or later with `node --version`.
- For emulator-specific issues, consult your emulator's documentation and community.