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
  const logs = [
    { ...log('[执行] 已过期'), match_id: 'old' },
    log(route),
    log('[推荐] 打出8号位盛宴之角 最佳评分 41.30'),
  ];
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

test('box DOM and OCR modes populate overlay recommendations, deck labels, win rate, and dock right', () => {
  const boxDomStatus = {
    ...status,
    strategy: { key: 'hsbox' },
    box_dom: { enabled: true },
    box_context: { connected: true, win_rate: 57.75 },
    concede_detect: { enabled: false, threshold: 20, rounds: 3, rate: null, streak: 0, checked_turn: null, triggered: false },
  };
  const boxLogs = [
    log('[推荐] 打出2号位随从「机械跃迁者」'),
    log('[执行] 打出2号位随从「机械跃迁者」'),
    log('执行结果：已执行手牌：机械跃迁者'),
  ];
  const domView = matchView(boxDomStatus, boxLogs);
  assert.equal(domView.deck, '盒子 DOM');
  assert.equal(domView.dockRight, true);
  assert.deepEqual(domView.plan.steps, ['打出2号位随从「机械跃迁者」']);
  assert.equal(domView.plan.winProb, 57.75);
  assert.equal(domView.operations.length, 1);
  assert.equal(domView.operations[0].result, '成功');

  const opponentDomView = matchView(
    { ...boxDomStatus, match: { ...boxDomStatus.match, our_turn: false } },
    boxLogs,
  );
  assert.equal(opponentDomView.plan.winProb, null);

  const boxOcrStatus = {
    ...boxDomStatus,
    box_dom: { enabled: false },
    box_context: { connected: false, win_rate: null },
    concede_detect: { enabled: true, threshold: 20, rounds: 3, rate: 43.2, streak: 0, checked_turn: 15, triggered: false },
  };
  const ocrView = matchView(boxOcrStatus, [log('[推荐] 原文：结束回合')]);
  assert.equal(ocrView.deck, '盒子 OCR');
  assert.equal(ocrView.dockRight, true);
  assert.deepEqual(ocrView.plan.steps, ['结束回合']);
  assert.equal(ocrView.plan.winProb, 43.2);
});
