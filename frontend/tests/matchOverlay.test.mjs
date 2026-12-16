import assert from 'node:assert/strict';
import test from 'node:test';
import { matchView } from '../src/matchView.ts';

const status = {
  running: true, in_game: true, strategy: { key: 'hearthpilot:克苏恩瞎' },
  match: { id: 'current', turn: 15, our_turn: true, window: { x: 0, y: 0, width: 1512, height: 949 } },
};
const log = (msg) => ({ level: 'INFO', t: '14:06:20', msg, match_id: 'current' });
const route = '[策略推荐] T15 整回合路线（胜率 41.3% · 230ms）：1. 打出「盛宴之角」 → 2. 迅猛龙 → 德雷阿佳丝 ｜ 当前执行：打出8号位盛宴之角';

test('a dispatched click needs game confirmation and a retry is a separate attempt', () => {
  const logs = [log(route), log('[执行] 打出8号位法术「盛宴之角」'), log('执行结果：已执行手牌：盛宴之角')];
  assert.equal(matchView(status, logs).operations[0].result, '待确认');
  logs.push(log('动作 2s 未确认，重新执行（第 1 次）'), logs[1]);
  assert.deepEqual(matchView(status, logs).operations.map(x => x.result), ['未确认', '执行中']);
  logs.push(log('[操作确认] 打出8号位盛宴之角'));
  assert.deepEqual(matchView(status, logs).operations.map(x => x.result), ['未确认', '成功']);
});

test('discard old matches, keep arrows inside targets and suppress suggestions on opponent turn', () => {
  const logs = [{ ...log('[执行] 已过期'), match_id: 'old' }, log(route)];
  const view = matchView(status, logs);
  assert.equal(view.operations.length, 0);
  assert.deepEqual(view.plan.steps, ['打出「盛宴之角」', '迅猛龙 → 德雷阿佳丝']);
  assert.equal(view.plan.winProb, 41.3);
  const opponent = { ...status, match: { ...status.match, our_turn: false } };
  assert.deepEqual(matchView(opponent, logs).plan.steps, []);
});

test('read-only choices come from live advice even with an empty log buffer', () => {
  const recommendation = '[策略推荐] T15 发现/技能选择（胜率 41.2% · 141ms）：选 2号位「盛宴之角」 ｜ 备选：3号位';
  const advisor = { ...status, running: false, advising: true, match: { ...status.match, recommendation } };
  const view = matchView(advisor, [log('[执行] 旧动作')]);
  assert.deepEqual(view.plan.steps, ['选 2号位「盛宴之角」']);
  assert.equal(view.operations.length, 0);
  assert.equal(view.automatic, false);
  assert.equal(matchView({ ...advisor, in_game: false }, []), null);
});
