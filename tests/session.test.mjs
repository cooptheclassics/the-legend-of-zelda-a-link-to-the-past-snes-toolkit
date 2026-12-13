// Synthetic regression tests for the Zelda ALttP co-op session adapter.
// Uses invented data only. No game assets, ROM data, or proprietary content.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/session.mjs';

describe('session lifecycle', () => {
  test('start creates an active session with a host', () => {
    const session = createSession();
    assert.equal(session.state, 'idle');
    assert.ok(session.start('host-1'));
    assert.equal(session.state, 'active');
    assert.equal(session.hostId, 'host-1');
    assert.equal(session.playerCount, 1);
  });

  test('start fails if session is already active', () => {
    const session = createSession();
    session.start('host-1');
    assert.ok(!session.start('host-2'));
  });

  test('start fails with invalid id', () => {
    const session = createSession();
    assert.ok(!session.start(''));
    assert.ok(!session.start(null));
  });

  test('end terminates the session', () => {
    const session = createSession();
    session.start('host-1');
    assert.ok(session.end());
    assert.equal(session.state, 'ended');
    assert.equal(session.playerCount, 0);
  });

  test('end fails if no active session', () => {
    const session = createSession();
    assert.ok(!session.end());
  });
});

describe('player join and leave', () => {
  test('two players can join a session', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.join('guest-1', 'Link B');
    assert.ok(result.success);
    assert.equal(session.playerCount, 2);
  });

  test('duplicate join is rejected', () => {
    const session = createSession();
    session.start('host-1');
    session.join('guest-1');
    const result = session.join('guest-1');
    assert.ok(!result.success);
    assert.equal(result.reason, 'already-joined');
  });

  test('join fails when party is full', () => {
    const session = createSession({ capacity: 2 });
    session.start('host-1');
    session.join('guest-1');
    const result = session.join('guest-2');
    assert.ok(!result.success);
    assert.equal(result.reason, 'party-full');
  });

  test('player can leave and slot is freed', () => {
    const session = createSession({ capacity: 2 });
    session.start('host-1');
    session.join('guest-1');
    assert.ok(session.leave('guest-1'));
    assert.equal(session.playerCount, 1);
    const result = session.join('guest-2');
    assert.ok(result.success);
  });

  test('leave fails for non-member', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.leave('nobody');
    assert.ok(!result.success);
    assert.equal(result.reason, 'not-joined');
  });

  test('join fails without active session', () => {
    const session = createSession();
    const result = session.join('guest-1');
    assert.ok(!result.success);
    assert.equal(result.reason, 'no-session');
  });
});

describe('host migration', () => {
  test('host leaves and first player becomes host', () => {
    const session = createSession();
    session.start('host-1');
    session.join('guest-1');
    session.join('guest-2');
    session.leave('host-1');
    assert.equal(session.hostId, 'guest-1');
  });

  test('host migration when last player leaves', () => {
    const session = createSession();
    session.start('host-1');
    session.leave('host-1');
    assert.equal(session.hostId, null);
    assert.equal(session.playerCount, 0);
  });
});

describe('dungeon progress', () => {
  test('complete a valid dungeon', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.completeDungeon('earth');
    assert.ok(result.success);
    assert.equal(result.total, 1);
  });

  test('invalid dungeon is rejected', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.completeDungeon('dark-world-2');
    assert.ok(!result.success);
    assert.equal(result.reason, 'invalid-dungeon');
  });

  test('duplicate completion is rejected', () => {
    const session = createSession();
    session.start('host-1');
    session.completeDungeon('earth');
    const result = session.completeDungeon('earth');
    assert.ok(!result.success);
    assert.equal(result.reason, 'already-completed');
  });

  test('defeat boss in dungeon', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.defeatBoss('tower-of-hera');
    assert.ok(result.success);
    const progress = session.getDungeonProgress();
    assert.ok(progress['tower-of-hera'].bossDefeated);
    assert.ok(!progress['tower-of-hera'].completed);
  });

  test('duplicate boss defeat is rejected', () => {
    const session = createSession();
    session.start('host-1');
    session.defeatBoss('tower-of-hera');
    const result = session.defeatBoss('tower-of-hera');
    assert.ok(!result.success);
    assert.equal(result.reason, 'already-defeated');
  });

  test('complete dungeon also marks boss defeated', () => {
    const session = createSession();
    session.start('host-1');
    session.completeDungeon('desert-palace');
    const progress = session.getDungeonProgress();
    assert.ok(progress['desert-palace'].completed);
    assert.ok(progress['desert-palace'].bossDefeated);
  });

  test('dungeon count tracks completions', () => {
    const session = createSession();
    session.start('host-1');
    assert.equal(session.getDungeonCount(), 0);
    session.completeDungeon('earth');
    session.completeDungeon('bootgy');
    assert.equal(session.getDungeonCount(), 2);
  });

  test('all valid dungeons can be completed', () => {
    const session = createSession();
    session.start('host-1');
    const dungeons = ['earth', 'bootgy', 'tower-of-hera', 'desert-palace',
      'dark-world', 'swamp-palace', 'treasure-game', 'hype-cave-quest',
      'ice-palace', 'mimic', 'skull-woods', 'agahnim', 'turtle-rock', 'ganon'];
    for (const d of dungeons) {
      const result = session.completeDungeon(d);
      assert.ok(result.success, `Failed to complete ${d}`);
    }
    assert.equal(session.getDungeonCount(), 14);
  });
});

describe('item tracking', () => {
  test('collect a valid item', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.collectItem('sword');
    assert.ok(result.success);
    assert.ok(session.hasItem('sword'));
  });

  test('invalid item is rejected', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.collectItem('mastersword');
    assert.ok(!result.success);
    assert.equal(result.reason, 'invalid-item');
  });

  test('duplicate item is rejected', () => {
    const session = createSession();
    session.start('host-1');
    session.collectItem('sword');
    const result = session.collectItem('sword');
    assert.ok(!result.success);
    assert.equal(result.reason, 'already-collected');
  });

  test('all valid items can be collected', () => {
    const session = createSession();
    session.start('host-1');
    const items = ['sword', 'shield', 'bow', 'boomerang', 'hookshot', 'bomb',
      'magic-power-upgrade', 'pegasus-boots', 'cane-of-somaria', 'cane-of-byrna'];
    for (const i of items) {
      const result = session.collectItem(i);
      assert.ok(result.success, `Failed to collect ${i}`);
    }
    assert.equal(session.getItems().length, 10);
  });

  test('item list is sorted', () => {
    const session = createSession();
    session.start('host-1');
    session.collectItem('hookshot');
    session.collectItem('bow');
    const items = session.getItems();
    assert.deepEqual(items, ['bow', 'hookshot']);
  });

  test('item collect fails without active session', () => {
    const session = createSession();
    const result = session.collectItem('sword');
    assert.ok(!result.success);
    assert.equal(result.reason, 'no-session');
  });
});

describe('health and damage', () => {
  test('player starts at 3 health', () => {
    const session = createSession();
    session.start('host-1');
    const members = session.members();
    assert.equal(members[0].health, 3);
  });

  test('take damage reduces health', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.takeDamage('host-1', 1);
    assert.ok(result.success);
    assert.equal(result.health, 2);
    assert.ok(!result.dead);
  });

  test('death when health reaches 0', () => {
    const session = createSession();
    session.start('host-1');
    session.takeDamage('host-1', 3);
    const result = session.takeDamage('host-1', 1);
    assert.ok(result.success);
    assert.equal(result.health, 0);
    assert.ok(result.dead);
  });

  test('invalid damage is rejected', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.takeDamage('host-1', -1);
    assert.ok(!result.success);
    assert.equal(result.reason, 'invalid-damage');
  });
});

describe('rupees and keys', () => {
  test('add rupees to player', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.addRupees('host-1', 50);
    assert.ok(result.success);
    assert.equal(result.rupees, 50);
  });

  test('add keys to player', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.addKeys('host-1', 3);
    assert.ok(result.success);
    assert.equal(result.keys, 3);
  });

  test('rupees and keys accumulate', () => {
    const session = createSession();
    session.start('host-1');
    session.addRupees('host-1', 10);
    session.addRupees('host-1', 20);
    session.addKeys('host-1', 1);
    session.addKeys('host-1', 2);
    const members = session.members();
    assert.equal(members[0].rupees, 30);
    assert.equal(members[0].keys, 3);
  });

  test('invalid rupee amount is rejected', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.addRupees('host-1', -5);
    assert.ok(!result.success);
    assert.equal(result.reason, 'invalid-amount');
  });

  test('rupees and keys fail for non-member', () => {
    const session = createSession();
    session.start('host-1');
    const r = session.addRupees('nobody', 10);
    const k = session.addKeys('nobody', 1);
    assert.ok(!r.success);
    assert.ok(!k.success);
  });
});

describe('region tracking', () => {
  test('player starts at light-world-hyrule-castle', () => {
    const session = createSession();
    session.start('host-1');
    const members = session.members();
    assert.equal(members[0].region, 'light-world-hyrule-castle');
  });

  test('move to a new region', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.moveToRegion('host-1', 'dark-world');
    assert.ok(result.success);
    assert.equal(result.region, 'dark-world');
    assert.equal(session.currentRegion, 'dark-world');
  });

  test('invalid region is rejected', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.moveToRegion('host-1', '');
    assert.ok(!result.success);
    assert.equal(result.reason, 'invalid-region');
  });

  test('move fails for non-member', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.moveToRegion('nobody', 'death-mountain');
    assert.ok(!result.success);
    assert.equal(result.reason, 'not-joined');
  });
});

describe('ready state', () => {
  test('setReady returns false until all players are ready', () => {
    const session = createSession();
    session.start('host-1');
    session.join('guest-1');
    assert.ok(!session.setReady('host-1'));
    assert.ok(session.setReady('guest-1'));
  });

  test('resetReady clears all ready flags', () => {
    const session = createSession();
    session.start('host-1');
    session.join('guest-1');
    session.setReady('host-1');
    session.setReady('guest-1');
    session.resetReady();
    const members = session.members();
    assert.ok(members.every(m => !m.ready));
  });

  test('setReady fails for non-member', () => {
    const session = createSession();
    session.start('host-1');
    assert.ok(!session.setReady('nobody'));
  });
});

describe('reconnect', () => {
  test('reconnecting active player preserves state', () => {
    const session = createSession();
    session.start('host-1');
    session.join('guest-1');
    session.takeDamage('guest-1', 1);
    session.addRupees('guest-1', 100);
    session.moveToRegion('guest-1', 'dark-world');
    const result = session.reconnect('guest-1');
    assert.ok(result.success);
    assert.ok(result.recovered);
    assert.equal(result.health, 2);
    assert.equal(result.region, 'dark-world');
  });

  test('reconnect as new player when not previously joined', () => {
    const session = createSession();
    session.start('host-1');
    const result = session.reconnect('new-player', 'New Link');
    assert.ok(result.success);
    assert.equal(session.playerCount, 2);
  });

  test('reconnect fails without active session', () => {
    const session = createSession();
    const result = session.reconnect('guest-1');
    assert.ok(!result.success);
    assert.equal(result.reason, 'no-session');
  });
});

describe('members listing', () => {
  test('members returns correct summaries', () => {
    const session = createSession();
    session.start('host-1');
    session.join('guest-1', 'Link B');
    const members = session.members();
    assert.equal(members.length, 2);
    assert.equal(members[0].id, 'host-1');
    assert.equal(members[0].isHost, true);
    assert.equal(members[1].id, 'guest-1');
    assert.equal(members[1].name, 'Link B');
    assert.equal(members[1].isHost, false);
  });
});

describe('capacity', () => {
  test('default capacity is 4', () => {
    const session = createSession();
    assert.equal(session.capacity, 4);
  });

  test('4 players can join', () => {
    const session = createSession();
    session.start('p0');
    session.join('p1');
    session.join('p2');
    session.join('p3');
    assert.equal(session.playerCount, 4);
    const result = session.join('p4');
    assert.ok(!result.success);
    assert.equal(result.reason, 'party-full');
  });
});

describe('multi-player stress', () => {
  test('4 players exploring Hyrule together', () => {
    const session = createSession();
    session.start('p0');
    session.join('p1');
    session.join('p2');
    session.join('p3');
    session.completeDungeon('earth');
    session.completeDungeon('bootgy');
    session.collectItem('sword');
    session.collectItem('bow');
    session.takeDamage('p0', 1);
    session.addRupees('p1', 200);
    session.moveToRegion('p2', 'dark-world');
    session.moveToRegion('p3', 'death-mountain');
    const members = session.members();
    assert.equal(members.length, 4);
    assert.equal(members[0].health, 2);
    assert.equal(members[1].rupees, 200);
    assert.equal(members[2].region, 'dark-world');
    assert.equal(members[3].region, 'death-mountain');
    assert.equal(session.getDungeonCount(), 2);
    assert.equal(session.getItems().length, 2);
  });

  test('rapid join and leave does not corrupt state', () => {
    const session = createSession({ capacity: 4 });
    session.start('host');
    for (let i = 0; i < 10; i++) {
      session.join(`temp-${i}`);
      session.leave(`temp-${i}`);
    }
    assert.equal(session.playerCount, 1);
    assert.equal(session.hostId, 'host');
  });
});