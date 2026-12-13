// Session adapter for Zelda: A Link to the Past co-op kit.
// Manages party membership, dungeon progress, item tracking, and player
// lifecycle for a cooperative exploration session in Hyrule.
//
// This module contains original code for coordinating a cooperative
// multiplayer session. It does not contain or depend on decompiled game
// logic, assets, or proprietary data. Game-specific behavior is
// described by public documentation of the original ALttP SNES release.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';


// Load controller configuration from launcher
function loadControllerConfig() {
  try {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const configPath = join(__dirname, '..', 'controller-config.json');
    if (existsSync(configPath)) {
      const content = readFileSync(configPath, 'utf8');
      return JSON.parse(content);
    }
  } catch (error) {
    console.warn('Could not load controller config:', error.message);
  }
  return null;
}



const MAX_PARTY_SIZE = 4;

const DUNGEONS = [
  "earth", "bootgy", "tower-of-hera", "desert-palace",
  "dark-world", "swamp-palace", "treasure-game", "hype-cave-quest",
  "ice-palace", "mimic", "skull-woods", "agahnim", "turtle-rock",
  "ganon"
];

const ITEMS = [
  "sword", "shield", "bow", "boomerang", "hookshot", "bomb",
  "magic-power-upgrade", "pegasus-boots", "cane-of-somaria",
  "cane-of-byrna"
];

/**
 * Creates a new cooperative session for Zelda: A Link to the Past.
 * @param {object} options
 * @param {number} [options.capacity=4] - Maximum simultaneous players.
 * @returns {Session} The session controller.
 */
export function createSession(options = {}) {

  // Load controller configuration
  const controllerConfig = loadControllerConfig();
  if (controllerConfig) {
    console.log('Loaded controller configuration:', controllerConfig.name);
  }
  const capacity = options.capacity ?? MAX_PARTY_SIZE;
  const players = new Map();
  const dungeonProgress = new Map();
  const sharedItems = new Set();
  let hostId = null;
  let state = "idle";
  let currentRegion = "light-world-hyrule-castle";

  function notify(event, data) {
    // Event hook for the game adapter layer to consume.
  }

  return {
    get state() { return state; },
    get hostId() { return hostId; },
    get playerCount() { return players.size; },
    get capacity() { return capacity; },
    get currentRegion() { return currentRegion; },

    /**
     * Start a new session with the given host.
     * @param {string} id - Unique player identifier for the host.
     * @returns {boolean} true if session started successfully.
     */
    start(id) {
      if (state !== "idle") return false;
      if (!id || typeof id !== "string") return false;
      state = "active";
      hostId = id;
      players.set(id, {
        id,
        joined: Date.now(),
        health: 3,
        rupees: 0,
        keys: 0,
        region: "light-world-hyrule-castle",
        ready: false
      });
      for (const d of DUNGEONS) {
        dungeonProgress.set(d, { completed: false, bossDefeated: false });
      }
      notify("session-start", { hostId: id, capacity });
      return true;
    },

    /**
     * End the current session.
     * @returns {boolean} true if session was active.
     */
    end() {
      if (state !== "active") return false;
      state = "ended";
      players.clear();
      dungeonProgress.clear();
      sharedItems.clear();
      hostId = null;
      currentRegion = "light-world-hyrule-castle";
      notify("session-end", {});
      return true;
    },

    /**
     * A player joins the session.
     * @param {string} id - Unique player identifier.
     * @param {string} [name] - Display name.
     * @returns {object} Result with success flag and current player list.
     */
    join(id, name) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!id || typeof id !== "string") return { success: false, reason: "invalid-id" };
      if (players.has(id)) return { success: false, reason: "already-joined" };
      if (players.size >= capacity) return { success: false, reason: "party-full" };
      players.set(id, {
        id,
        name: name || `Link ${players.size + 1}`,
        joined: Date.now(),
        health: 3,
        rupees: 0,
        keys: 0,
        region: "light-world-hyrule-castle",
        ready: false
      });
      notify("player-join", { id, name, count: players.size });
      return { success: true, players: this.members() };
    },

    /**
     * A player leaves the session.
     * @param {string} id - Unique player identifier.
     * @returns {object} Result with success flag and updated player list.
     */
    leave(id) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!players.has(id)) return { success: false, reason: "not-joined" };
      players.delete(id);
      if (hostId === id) {
        hostId = players.size > 0 ? [...players.keys()][0] : null;
        if (hostId) notify("host-migration", { newHostId: hostId });
      }
      notify("player-leave", { id, count: players.size });
      return { success: true, players: this.members() };
    },

    /**
     * A player reconnects after a disconnect.
     * @param {string} id - Unique player identifier.
     * @param {string} [name] - Display name.
     * @returns {object} Result with success flag and recovered state.
     */
    reconnect(id, name) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (players.has(id)) {
        const player = players.get(id);
        player.reconnected = true;
        player.reconnectTime = Date.now();
        notify("player-reconnect", { id });
        return { success: true, recovered: true, health: player.health, region: player.region };
      }
      return this.join(id, name);
    },

    /**
     * Record dungeon completion for the party.
     * @param {string} dungeon - Dungeon identifier.
     * @returns {object} Result with success and current progress.
     */
    completeDungeon(dungeon) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!DUNGEONS.includes(dungeon)) return { success: false, reason: "invalid-dungeon" };
      const progress = dungeonProgress.get(dungeon);
      if (progress.completed) return { success: false, reason: "already-completed" };
      progress.completed = true;
      progress.bossDefeated = true;
      notify("dungeon-completed", { dungeon, total: this.getDungeonCount() });
      return { success: true, dungeon, total: this.getDungeonCount() };
    },

    /**
     * Record a boss defeat within a dungeon.
     * @param {string} dungeon - Dungeon identifier.
     * @returns {object} Result with success.
     */
    defeatBoss(dungeon) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!DUNGEONS.includes(dungeon)) return { success: false, reason: "invalid-dungeon" };
      const progress = dungeonProgress.get(dungeon);
      if (progress.bossDefeated) return { success: false, reason: "already-defeated" };
      progress.bossDefeated = true;
      notify("boss-defeated", { dungeon });
      return { success: true, dungeon };
    },

    /**
     * Get count of completed dungeons.
     * @returns {number} Number of completed dungeons.
     */
    getDungeonCount() {
      let count = 0;
      for (const progress of dungeonProgress.values()) {
        if (progress.completed) count++;
      }
      return count;
    },

    /**
     * Get full dungeon progress state.
     * @returns {object} Map of dungeon to progress object.
     */
    getDungeonProgress() {
      const result = {};
      for (const [dungeon, progress] of dungeonProgress) {
        result[dungeon] = { ...progress };
      }
      return result;
    },

    /**
     * Collect a shared item for the party.
     * @param {string} item - Item identifier.
     * @returns {object} Result with success and current item list.
     */
    collectItem(item) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!ITEMS.includes(item)) return { success: false, reason: "invalid-item" };
      if (sharedItems.has(item)) return { success: false, reason: "already-collected" };
      sharedItems.add(item);
      notify("item-collected", { item, total: sharedItems.size });
      return { success: true, item, items: this.getItems() };
    },

    /**
     * Check if an item has been collected.
     * @param {string} item - Item identifier.
     * @returns {boolean} true if collected.
     */
    hasItem(item) {
      return sharedItems.has(item);
    },

    /**
     * Get all collected items.
     * @returns {Array} Sorted array of item names.
     */
    getItems() {
      return [...sharedItems].sort();
    },

    /**
     * Record player damage.
     * @param {string} playerId - The player who took damage.
     * @param {number} amount - Damage amount (hearts).
     * @returns {object} Result with health remaining and death flag.
     */
    takeDamage(playerId, amount) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!players.has(playerId)) return { success: false, reason: "not-joined" };
      if (typeof amount !== "number" || amount < 0) return { success: false, reason: "invalid-damage" };
      const player = players.get(playerId);
      player.health = Math.max(0, player.health - amount);
      const dead = player.health <= 0;
      notify("player-damage", { playerId, health: player.health, dead });
      return { success: true, health: player.health, dead };
    },

    /**
     * Add rupees to a player.
     * @param {string} playerId - The player.
     * @param {number} amount - Rupee amount.
     * @returns {object} Result with new rupee count.
     */
    addRupees(playerId, amount) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!players.has(playerId)) return { success: false, reason: "not-joined" };
      if (typeof amount !== "number" || amount < 0) return { success: false, reason: "invalid-amount" };
      const player = players.get(playerId);
      player.rupees += amount;
      notify("rupees-added", { playerId, rupees: player.rupees });
      return { success: true, rupees: player.rupees };
    },

    /**
     * Add keys to a player.
     * @param {string} playerId - The player.
     * @param {number} amount - Key amount.
     * @returns {object} Result with new key count.
     */
    addKeys(playerId, amount) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!players.has(playerId)) return { success: false, reason: "not-joined" };
      if (typeof amount !== "number" || amount < 0) return { success: false, reason: "invalid-amount" };
      const player = players.get(playerId);
      player.keys += amount;
      notify("keys-added", { playerId, keys: player.keys });
      return { success: true, keys: player.keys };
    },

    /**
     * Move a player to a new region.
     * @param {string} playerId - The player.
     * @param {string} region - Region identifier.
     * @returns {object} Result with success and new region.
     */
    moveToRegion(playerId, region) {
      if (state !== "active") return { success: false, reason: "no-session" };
      if (!players.has(playerId)) return { success: false, reason: "not-joined" };
      if (!region || typeof region !== "string") return { success: false, reason: "invalid-region" };
      const player = players.get(playerId);
      player.region = region;
      currentRegion = region;
      notify("player-move", { playerId, region });
      return { success: true, region };
    },

    /**
     * Mark a player as ready for the next phase.
     * @param {string} id - Player identifier.
     * @returns {boolean} true if all players are now ready.
     */
    setReady(id) {
      if (!players.has(id)) return false;
      players.get(id).ready = true;
      return [...players.values()].every(p => p.ready);
    },

    /**
     * Reset ready state for all players.
     */
    resetReady() {
      for (const player of players.values()) {
        player.ready = false;
      }
    },

    /**
     * List all current members.
     * @returns {Array} Array of player summary objects.
     */
    members() {
      return [...players.values()].map(p => ({
        id: p.id,
        name: p.name,
        health: p.health,
        rupees: p.rupees,
        keys: p.keys,
        region: p.region,
        ready: p.ready,
        isHost: p.id === hostId
      }));
    },
    getControllerAssignment(playerId) {
      if (!controllerConfig) return null;
      const playerIndex = [...players.keys()].indexOf(playerId);
      if (playerIndex === -1) return null;
      
      const assignment = controllerConfig.players?.[playerIndex];
      if (!assignment) return null;
      
      return {
        player: assignment.player,
        controllerId: assignment.controller_id,
        controllerName: assignment.controller_name,
        keyboardMapping: assignment.keyboard_mapping
      };
    },

    getAllControllerAssignments() {
      if (!controllerConfig) return [];
      return controllerConfig.players?.map(assignment => ({
        player: assignment.player,
        controllerId: assignment.controller_id,
        controllerName: assignment.controller_name,
        keyboardMapping: assignment.keyboard_mapping
      })) || [];
    }

  };
}