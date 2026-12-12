import {available, categories, commit, totals} from './engine.mjs';

// Use the actual scoring path so the preview includes both bonuses and Joker restrictions.
export function scoreOptions(game) {
  if (!game.rolls) return [];
  const before = totals(game);
  return available(game).map(id => {
    const result = commit(game, id);
    const after = totals(result.game);
    return {
      id,
      name: categories.find(c => c.id === id).name,
      points: result.points,
      upperBonus: after.bonus - before.bonus,
      extra: result.extra,
      gain: after.total - before.total,
      total: after.total
    };
  }).sort((a, b) => b.gain - a.gain);
}
