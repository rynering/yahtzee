import test from 'node:test';
import assert from 'node:assert/strict';
import {freshGame, categories} from '../dist/engine.mjs';
import {scoreOptions} from '../dist/preview.mjs';

test('preview ignores the placeholder dice and never changes a rolled game', () => {
  const g = freshGame();
  assert.deepEqual(scoreOptions(g), []);
  g.dice = [5,4,5,5,4];
  g.rolls = 2;
  g.held[0] = true;
  const before = structuredClone(g);
  const [top, second] = scoreOptions(g);
  assert.equal(top.id, 'full');
  assert.equal(top.gain, 25);
  assert.equal(second.gain, 23);
  assert.deepEqual(g, before);
  g.scores.full = 0;
  assert.equal(scoreOptions(g)[0].id, 'three');
  assert.ok(!scoreOptions(g).some(c => c.id === 'full'));
});

test('an upper bonus can outweigh a large straight', () => {
  const g = {...freshGame(), rolls: 1, dice: [2,3,4,5,6]};
  Object.assign(g.scores, {ones:4,twos:8,threes:12,fours:16,fives:20});
  const [top, next] = scoreOptions(g);
  assert.equal(top.id, 'sixes');
  assert.equal(top.gain, 41);
  assert.equal(top.total, 101);
  assert.equal(next.gain, 40);
  assert.equal(next.upperBonus, 0);
});

test('combined bonuses show the only legal Joker choice and the full gain', () => {
  const g = {...freshGame(), rolls: 3, dice: [6,6,6,6,6]};
  Object.assign(g.scores, {ones:3,twos:6,threes:9,fours:12,fives:15,yahtzee:50});
  assert.deepEqual(scoreOptions(g), [
    {id:'sixes',name:'Sixes',points:30,upperBonus:35,extra:100,gain:165,total:260}
  ]);
  g.scores.sixes = 18;
  assert.equal(scoreOptions(g)[0].gain, 140);
  g.scores.yahtzee = 0;
  assert.equal(scoreOptions(g)[0].gain, 40);
});

test('scratches stay legal and a finished scorecard has no suggestions', () => {
  const g = {...freshGame(), rolls: 3, dice: [2,3,4,5,6]};
  for (const c of categories) g.scores[c.id] = 0;
  g.scores.ones = null;
  assert.equal(scoreOptions(g)[0].gain, 0);
  g.scores.ones = 0;
  assert.deepEqual(scoreOptions(g), []);
});
