import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Button,
  Input,
  Popconfirm,
  Progress,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  ArrowsClockwise,
  Brain,
  CheckCircle,
  Copy,
  Crosshair,
  Eye,
  FlagBanner,
  Flame,
  GameController,
  MagnifyingGlass,
  Play,
  Robot,
  ShieldWarning,
  Sparkle,
  Stop,
  Sword,
  TerminalWindow,
  Timer,
  Trophy,
  Warning,
} from '@phosphor-icons/react';
import { api, detectHostPlatform, forceStopAutomation } from '../api';
import { parseLatestStrategy, type matchView } from '../matchView';
import {
  HS_CLASSES,
  inferDeckClass,
  type HearthPilotEndpointInfo,
  type LiveServiceItem,
  type LogEntry,
  type StatusSnapshot,
} from '../types';

const { Text } = Typography;

interface RunCockpitProps {
  connected?: boolean;
  status: StatusSnapshot | null;
  logs: LogEntry[];
  view: ReturnType<typeof matchView>;
  pilotInfo: HearthPilotEndpointInfo | null;
  onRefreshStatus: () => Promise<void>;
  onRefreshPilot?: () => Promise<void>;
  onClearLocalLogs: () => void;
  onOpenInitPage?: () => void;
}

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RunCockpit: React.FC<RunCockpitProps> = ({
  connected = true,
  status,
  logs,
  view,
  pilotInfo,
  onRefreshStatus,
  onClearLocalLogs,
  onOpenInitPage,
}) => {
  const { message } = AntdApp.useApp();
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [selectedDeck, setSelectedDeck] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const advising = Boolean(status?.advising);
  const [copiedDeckCode, setCopiedDeckCode] = useState<boolean>(false);

  const [logCategory, setLogCategory] = useState<'ALL' | 'STRATEGY' | 'EXEC' | 'WARN'>('ALL');
  const [logSearch, setLogSearch] = useState<string>('');
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const terminalRef = useRef<HTMLDivElement | null>(null);

  const hostPlatform = useMemo(() => detectHostPlatform(), []);
  const stopHotkeyTag = status?.hotkey_label || 'Ctrl+Q';
  const stopHotkeySpaced = stopHotkeyTag.replace('+', ' + ');

  const lastServerKeyRef = useRef<string>('');
  useEffect(() => {
    const serverKey = status?.strategy?.key || '';
    if (serverKey && (!selectedDeck || serverKey !== lastServerKeyRef.current)) {
      lastServerKeyRef.current = serverKey;
      setSelectedDeck(serverKey);
    }
  }, [status?.strategy?.key, selectedDeck]);

  const strategyOptions = useMemo(() => {
    return (status?.strategy_options || []).filter((o) => o.key.startsWith('hearthpilot:'));
  }, [status?.strategy_options]);

  const filteredDecks = useMemo(() => {
    if (classFilter === 'ALL') return strategyOptions;
    return strategyOptions.filter((opt) => inferDeckClass(opt.key).code === classFilter);
  }, [strategyOptions, classFilter]);

  const currentDeckOption = useMemo(() => {
    return strategyOptions.find((o) => o.key === selectedDeck) || null;
  }, [strategyOptions, selectedDeck]);

  const currentDeckCleanName = useMemo(() => {
    if (!currentDeckOption) return '未选择套牌';
    return currentDeckOption.label.replace(/^HearthPilot\s*·\s*/, '').trim();
  }, [currentDeckOption]);

  const handleSelectDeck = async (nextKey: string) => {
    if (advising) return;
    setSelectedDeck(nextKey);
    setCopiedDeckCode(false);
    lastServerKeyRef.current = nextKey;
    try {
      const res = await api.saveStrategy(nextKey);
      if (!res.ok) {
        message.error(res.error || '切换策略套牌失败');
      } else {
        const clean = nextKey.replace(/^hearthpilot:/, '');
        message.success(`已切换策略套牌为「${clean}」`);
        await onRefreshStatus();
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '切换套牌异常');
    }
  };

  const handleSelectClassFilter = (nextClassCode: string) => {
    if (advising) return;
    setClassFilter(nextClassCode);
    if (nextClassCode !== 'ALL') {
      const classDecks = strategyOptions.filter(
        (opt) => inferDeckClass(opt.key).code === nextClassCode
      );
      if (classDecks.length > 0 && !classDecks.some((opt) => opt.key === selectedDeck)) {
        void handleSelectDeck(classDecks[0].key);
      }
    }
  };

  const handleCopyDeckCode = async () => {
    const code = currentDeckOption?.deck_code?.trim();
    if (!code) {
      message.warning('当前套牌暂无卡组代码');
      return;
    }
    const formatted = `### ${currentDeckCleanName}\n${code}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedDeckCode(true);
      message.success(`已复制《${currentDeckCleanName}》卡组代码，可直接在炉石「我的收藏 → 新建套牌」导入`);
      window.setTimeout(() => setCopiedDeckCode(false), 2000);
    } catch {
      message.error('复制失败，请手动选中代码复制');
    }
  };

  const executeStart = async () => {
    if (!selectedDeck || !selectedDeck.startsWith('hearthpilot:')) {
      message.warning('请先从列表中选择一套训练卡组');
      return;
    }
    setBusyAction('start');
    try {
      const res = await api.start(selectedDeck);
      if (!res.ok) {
        message.error(res.error || '启动挂机失败');
      } else {
        message.success(res.message || `已启动全自动挂机：${currentDeckCleanName}`);
        await onRefreshStatus();
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '启动请求异常');
    } finally {
      setBusyAction(null);
    }
  };

  const toggleAdvisor = async () => {
    if (!advising && (!selectedDeck || !selectedDeck.startsWith('hearthpilot:'))) {
      message.warning('请先从列表中选择一套训练卡组');
      return;
    }
    setBusyAction('advisor');
    try {
      const result = await api.setAdvisor(!advising, selectedDeck);
      if (!result.ok) {
        message.error(result.error || 'AI 提示模式切换失败');
        return;
      }
      message.success(
        result.message || (!advising ? '已开启只读 AI 提示浮窗，请在炉石中自行对战' : '已关闭只读 AI 提示')
      );
      await onRefreshStatus();
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'AI 提示模式切换失败');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStop = async (mode: 'now' | 'after_game') => {
    setBusyAction(`stop_${mode}`);
    try {
      if (mode === 'after_game') {
        const res = await api.stop('after_game');
        if (!res.ok) {
          message.error(res.error || '停止请求失败');
        } else {
          message.info(res.message || '已设置本局结束后自动停止');
          await onRefreshStatus();
        }
        return;
      }
      const res = await forceStopAutomation({
        onEscalate: () => {
          message.warning('挂机线程响应超时，正在强制终止并重启后端引擎…');
        },
      });
      if (!res.ok) {
        message.error(res.error || '停止请求失败');
      } else if (res.forced) {
        message.success(res.message);
        await onRefreshStatus();
      } else {
        message.info(res.message || '已停止挂机');
        await onRefreshStatus();
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '停止请求异常');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConcedeNow = async () => {
    setBusyAction('concede');
    try {
      const res = await api.concedeNow();
      if (!res.ok) {
        message.error(res.error || '认输执行失败');
      } else {
        message.success(res.message || '已发送当局认输指令');
        await onRefreshStatus();
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '认输指令异常');
    } finally {
      setBusyAction(null);
    }
  };

  const handleEnterBattle = async () => {
    setBusyAction('enter');
    try {
      const res = await api.enterBattle('standard');
      if (!res.ok) {
        message.error(res.error || '进入传统对战失败');
      } else {
        message.success(res.message || '正在引导进入传统对战界面');
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '操作异常');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestartHS = async () => {
    setBusyAction('restart_hs');
    try {
      const res = await api.restartHearthstone();
      if (!res.ok) {
        message.error(res.error || '重启炉石失败');
      } else {
        message.info(res.message || '已触发炉石客户端重启流程');
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '重启异常');
    } finally {
      setBusyAction(null);
    }
  };

  const plan = view?.plan ?? parseLatestStrategy([]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((item) => {
      const text = (item.clean || item.msg || item.text || '').trim();
      if (!text || text.startsWith('环境自检')) return false;
      const lvl = (item.eff_level || item.level || 'INFO').toUpperCase();
      if (logCategory === 'STRATEGY') {
        if (!text.includes('[策略推荐]') && !text.includes('[策略换牌]')) return false;
      } else if (logCategory === 'EXEC') {
        if (
          !text.includes('[执行]') &&
          !text.includes('[操作确认]') &&
          !text.includes('[操作失败]') &&
          !text.includes('执行结果：') &&
          !text.includes('[推荐]') &&
          !text.includes('推荐动作') &&
          !text.includes('执行成功') &&
          !text.includes('回合结束')
        ) {
          return false;
        }
      } else if (logCategory === 'WARN') {
        if (lvl !== 'WARN' && lvl !== 'ERROR') return false;
      }
      if (q && !text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [logs, logCategory, logSearch]);

  useEffect(() => {
    if (autoScroll && terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [filteredLogs.length, autoScroll]);

  const handleCopyLogs = async () => {
    const content = filteredLogs
      .slice(-200)
      .map((l) => `[${l.t || l.time || '--:--:--'}] [${l.level}] ${l.clean || l.msg || l.text || ''}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(content);
      message.success('已复制最近 200 条日志到剪贴板');
    } catch {
      message.error('复制失败，请手动选中复制');
    }
  };

  const isRunning = Boolean(status?.running || status?.starting);
  const isActiveMatch = Boolean(view);
  const stageDisplayLabel = advising
    ? view?.phase || '等待对局'
    : isRunning
      ? status?.state_label || '运行中'
      : status?.phase === 'waiting'
        ? '定时待命'
        : '就绪待机';

  const liveWinProb = !isActiveMatch
    ? null
    : !advising && status?.concede_detect?.rate != null
      ? Number(status.concede_detect.rate)
      : plan.winProb != null
        ? plan.winProb
        : null;

  const hsProcessAlive = status?.liveness?.process
    ? status.liveness.process !== 'stopped'
    : Boolean(isRunning && status?.state && status.state !== 'Leave Hearth Stone');

  // Real-time game & service health check: ONLY collect services that are NOT started!
  const unstartedServices = useMemo<LiveServiceItem[]>(() => {
    if (!connected) {
      return [
        {
          key: 'backend',
          label: '本地控制后端 (:8765)',
          running: false,
          detail: '本地后台服务未启动或正在重连',
        },
      ];
    }
    if (!status) return [];
    const list: LiveServiceItem[] = [];
    if (Array.isArray(status.live_services)) {
      for (const svc of status.live_services) {
        if (!svc.running) {
          list.push(svc);
        }
      }
    } else {
      if (!hsProcessAlive) {
        list.push({
          key: 'hearthstone',
          label: '《炉石传说》客户端',
          running: false,
          detail: '《炉石传说》未启动',
        });
      }
      if (pilotInfo && !pilotInfo.environment?.ready) {
        list.push({
          key: 'hearthpilot',
          label: 'HearthPilot 推理引擎',
          running: false,
          detail: '推理引擎未就绪',
        });
      }
    }
    if (hostPlatform === 'darwin' && status.permissions) {
      if (!status.permissions.accessibility) {
        list.push({
          key: 'perm_ax',
          label: 'macOS 辅助功能权限',
          running: false,
          detail: '未授权辅助功能',
        });
      }
      if (!status.permissions.screen) {
        list.push({
          key: 'perm_screen',
          label: 'macOS 屏幕录制权限',
          running: false,
          detail: '未授权屏幕录制',
        });
      }
    }
    return list;
  }, [connected, status, hsProcessAlive, pilotInfo, hostPlatform]);

  return (
    <div>
      {status?.last_error && (
        <Alert
          type="error"
          showIcon
          closable
          style={{ marginBottom: 14, borderRadius: 12 }}
          message="最近一次运行提示"
          description={status.last_error}
        />
      )}

      {/* Hero Command Deck: Left Deck Studio | Right Dual-Mode Action Dock */}
      <div className="hs-bezel">
        <div className="hs-bezel-inner">
          <div className="hs-command-hero">
            {/* Left: Trained Deck Selector + Deck Code */}
            <fieldset disabled={advising} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 10,
                  gap: 8,
                }}
              >
                <div className="hs-eyebrow">
                  <Sword size={14} weight="bold" style={{ color: 'var(--hs-accent)' }} />
                  <span>训练套牌选择</span>
                </div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  内置 {strategyOptions.length || 52} 套 HearthPilot 模型
                </Text>
              </div>

              <div className="hs-class-chips">
                <button
                  type="button"
                  disabled={advising}
                  className={`hs-class-chip ${classFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => handleSelectClassFilter('ALL')}
                >
                  全部 ({strategyOptions.length})
                </button>
                {HS_CLASSES.map((cls) => {
                  const count = strategyOptions.filter(
                    (o) => inferDeckClass(o.key).code === cls.code
                  ).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={cls.code}
                      type="button"
                      disabled={advising}
                      className={`hs-class-chip ${classFilter === cls.code ? 'active' : ''}`}
                      onClick={() => handleSelectClassFilter(cls.code)}
                    >
                      <span className="hs-class-dot" style={{ backgroundColor: cls.color }} />
                      <span>{cls.name}</span>
                      <span style={{ opacity: 0.65, fontSize: 11 }}>{count}</span>
                    </button>
                  );
                })}
              </div>

              {classFilter !== 'ALL' && filteredDecks.length > 0 && (
                <div className="hs-class-chips" style={{ marginBottom: 10 }}>
                  {filteredDecks.map((opt) => {
                    const clean = opt.label.replace(/^HearthPilot\s*·\s*/, '').trim();
                    const isSel = selectedDeck === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={advising}
                        className={`hs-class-chip ${isSel ? 'active' : ''}`}
                        onClick={() => handleSelectDeck(opt.key)}
                      >
                        {clean}
                      </button>
                    );
                  })}
                </div>
              )}

              <Select
                disabled={advising}
                showSearch
                size="large"
                style={{ width: '100%' }}
                placeholder="搜索或选择你在游戏内正在使用的训练卡组（例如：打脸法、随从克苏恩萨、傻龙战）"
                value={selectedDeck || undefined}
                onChange={handleSelectDeck}
                optionFilterProp="label"
                filterOption={(input, option) =>
                  String(option?.searchText || '')
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
                options={filteredDecks.map((opt) => {
                  const cls = inferDeckClass(opt.key);
                  const clean = opt.label.replace(/^HearthPilot\s*·\s*/, '').trim();
                  return {
                    value: opt.key,
                    searchText: `${clean} ${cls.name} ${opt.key}`,
                    label: (
                      <Space size={8}>
                        <Tag
                          bordered={false}
                          style={{
                            margin: 0,
                            backgroundColor: `${cls.color}1c`,
                            color: cls.color,
                            fontWeight: 600,
                            fontSize: 12,
                          }}
                        >
                          {cls.name}
                        </Tag>
                        <span style={{ fontWeight: 600 }}>{clean}</span>
                      </Space>
                    ),
                  };
                })}
              />

              {currentDeckOption?.deck_code && (
                <div className="hs-deck-code-bar">
                  <Tag
                    bordered={false}
                    color="processing"
                    style={{ margin: 0, fontWeight: 600, fontSize: 11, borderRadius: 6, flexShrink: 0 }}
                  >
                    卡组代码
                  </Tag>
                  <Text
                    style={{
                      flex: 1,
                      minWidth: 0,
                      fontFamily: 'var(--hs-font-mono)',
                      fontSize: 11.5,
                      color: 'var(--hs-text-secondary)',
                      userSelect: 'all',
                    }}
                    ellipsis={{ tooltip: currentDeckOption.deck_code }}
                  >
                    {currentDeckOption.deck_code}
                  </Text>
                  <Button
                    size="small"
                    type={copiedDeckCode ? 'primary' : 'default'}
                    ghost={copiedDeckCode}
                    icon={
                      copiedDeckCode ? (
                        <CheckCircle size={13} weight="fill" />
                      ) : (
                        <Copy size={13} />
                      )
                    }
                    onClick={() => void handleCopyDeckCode()}
                    style={{ flexShrink: 0, borderRadius: 7, fontWeight: 600, fontSize: 11.5 }}
                  >
                    {copiedDeckCode ? '已复制' : '复制'}
                  </Button>
                </div>
              )}
            </fieldset>

            {/* Right: Dual-Mode Action Dock (Auto Operation vs Read-Only AI Hint) */}
            <div className="hs-action-dock">
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 10,
                  }}
                >
                  <span className="hs-eyebrow">
                    {advising ? (
                      <>
                        <Eye size={14} weight="fill" style={{ color: 'var(--hs-emerald)' }} />
                        <span style={{ color: 'var(--hs-emerald)' }}>只读 AI 提示模式运行中</span>
                      </>
                    ) : isRunning ? (
                      <>
                        <Robot size={14} weight="fill" style={{ color: 'var(--hs-accent)' }} />
                        <span style={{ color: 'var(--hs-accent)' }}>全自动挂机运行中</span>
                      </>
                    ) : (
                      <span>选择运行模式（操作 / 只读）</span>
                    )}
                  </span>
                  {status?.schedule_start && (
                    <Tag color="processing" bordered={false} style={{ margin: 0, borderRadius: 999, fontSize: 11 }}>
                      定时 {status.schedule_start.slice(11, 16)}
                    </Tag>
                  )}
                </div>

                {!isRunning ? (
                  <div className="hs-mode-btn-row">
                    <button
                      type="button"
                      className="hs-mode-cta is-auto"
                      disabled={!selectedDeck || advising || busyAction === 'advisor' || !connected}
                      onClick={() => void executeStart()}
                    >
                      <span className="hs-mode-icon">
                        <Play size={18} weight="fill" />
                      </span>
                      <span>
                        <span className="hs-mode-title">
                          {busyAction === 'start' ? '启动中…' : '开始挂机'}
                        </span>
                        <span className="hs-mode-sub">自动操作 · 接管出牌</span>
                      </span>
                    </button>

                    <button
                      type="button"
                      className={`hs-mode-cta is-hint ${advising ? 'is-active' : ''}`}
                      disabled={(!selectedDeck && !advising) || busyAction === 'start' || !connected}
                      onClick={() => void toggleAdvisor()}
                    >
                      <span className="hs-mode-icon">
                        {advising ? <Stop size={18} weight="fill" /> : <Sparkle size={18} weight="fill" />}
                      </span>
                      <span>
                        <span className="hs-mode-title">
                          {busyAction === 'advisor'
                            ? '切换中…'
                            : advising
                              ? '关闭 AI 提示'
                              : '开启 AI 提示'}
                        </span>
                        <span className="hs-mode-sub">
                          {advising ? '浮窗运行中 · 点击关闭' : '只读推荐 · 不操作鼠标'}
                        </span>
                      </span>
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    <Button
                      danger
                      type="primary"
                      size="large"
                      loading={busyAction === 'stop_now'}
                      icon={<Stop size={17} weight="fill" />}
                      onClick={() => handleStop('now')}
                      style={{ flex: 1, height: 48, fontWeight: 700, borderRadius: 11 }}
                    >
                      立即停止挂机
                    </Button>
                    <Button
                      size="large"
                      type={status?.stop_after_game ? 'primary' : 'default'}
                      ghost={status?.stop_after_game}
                      loading={busyAction === 'stop_after_game'}
                      icon={<Timer size={17} weight="duotone" />}
                      onClick={() => handleStop('after_game')}
                      style={{ height: 48, borderRadius: 11, fontWeight: 600 }}
                    >
                      {status?.stop_after_game ? '已设本局后停' : '本局后停止'}
                    </Button>
                  </div>
                )}
              </div>

              {advising ? (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'var(--hs-emerald-soft)',
                    border: '1px solid var(--hs-emerald-border)',
                    fontSize: 12,
                    color: 'var(--hs-text-secondary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <Eye size={15} weight="duotone" style={{ color: 'var(--hs-emerald)', flexShrink: 0 }} />
                  <span>只读 AI 提示已就绪：进入炉石对局后左上角将自动弹出推荐浮窗，脚本不会触碰你的鼠标。</span>
                </div>
              ) : (
                <div className="hs-utility-strip">
                  <Button
                    size="small"
                    loading={busyAction === 'enter'}
                    icon={<GameController size={14} weight="duotone" />}
                    onClick={handleEnterBattle}
                    style={{ borderRadius: 8 }}
                  >
                    进入传统对战
                  </Button>
                  <Popconfirm
                    title="确认重启炉石传说客户端？"
                    okText="重启炉石"
                    cancelText="取消"
                    onConfirm={handleRestartHS}
                  >
                    <Button
                      size="small"
                      loading={busyAction === 'restart_hs'}
                      icon={<ArrowsClockwise size={14} />}
                      style={{ borderRadius: 8 }}
                    >
                      重启炉石
                    </Button>
                  </Popconfirm>
                  <Popconfirm
                    title="确认立即认输当前对局？"
                    okText="立即认输"
                    okButtonProps={{ danger: true }}
                    cancelText="取消"
                    onConfirm={handleConcedeNow}
                  >
                    <Button
                      size="small"
                      loading={busyAction === 'concede'}
                      icon={<FlagBanner size={14} weight="duotone" />}
                      style={{ borderRadius: 8 }}
                    >
                      当局认输
                    </Button>
                  </Popconfirm>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Compact Telemetry Strip */}
      <div className="hs-telemetry-strip">
        <div className="hs-telemetry-cell">
          <div
            className="hs-telemetry-badge"
            style={{
              background: advising
                ? 'var(--hs-emerald-soft)'
                : isRunning
                  ? 'var(--hs-accent-soft)'
                  : 'var(--hs-card-elevated)',
              color: advising
                ? 'var(--hs-emerald)'
                : isRunning
                  ? 'var(--hs-accent)'
                  : 'var(--hs-text-muted)',
              border: '1px solid var(--hs-shell-ring)',
            }}
          >
            {advising ? <Eye size={20} weight="duotone" /> : <Crosshair size={20} weight="duotone" />}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="hs-eyebrow">当前阶段与用时</div>
            <div className="hs-metric-value" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>{stageDisplayLabel}</span>
              {isActiveMatch && (
                <Tag color={advising ? 'success' : 'processing'} bordered={false} style={{ margin: 0, fontSize: 11.5 }}>
                  T{view?.turn ?? '-'}
                </Tag>
              )}
            </div>
            <div style={{ marginTop: 3, fontSize: 12, color: 'var(--hs-text-secondary)' }}>
              用时 <Text code style={{ fontSize: 11.5 }}>{formatDuration(isActiveMatch ? (status?.game_elapsed_sec || 0) : 0)}</Text>
              {advising ? ' · 只读 AI 提示' : status?.human_like?.enabled ? ' · 真人化已启用' : ' · 极速直驱'}
            </div>
          </div>
        </div>

        <div className="hs-telemetry-cell">
          <div
            className="hs-telemetry-badge"
            style={{
              background: 'rgba(245, 158, 11, 0.1)',
              color: '#d97706',
              border: '1px solid rgba(245, 158, 11, 0.2)',
            }}
          >
            <Trophy size={20} weight="duotone" />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="hs-eyebrow">对局战绩与胜率</div>
            <div className="hs-metric-value">
              {status?.wins ?? 0} 胜 / {status?.games ?? 0} 场
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 600,
                  marginLeft: 8,
                  color: (status?.win_rate || 0) >= 50 ? 'var(--hs-emerald)' : 'var(--hs-text-muted)',
                }}
              >
                {status?.games ? `${status.win_rate}%` : '--'}
              </span>
            </div>
            <div style={{ marginTop: 3, fontSize: 12, color: 'var(--hs-text-secondary)' }}>
              策略自动认输：{status?.concede_count ?? 0} 场
            </div>
          </div>
        </div>

        <div className="hs-telemetry-cell">
          <div
            className="hs-telemetry-badge"
            style={{
              background: 'var(--hs-accent-soft)',
              color: 'var(--hs-accent)',
              border: '1px solid var(--hs-shell-ring)',
            }}
          >
            <Brain size={20} weight="duotone" />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="hs-eyebrow">AI 实时局面胜率</div>
            <div className="hs-metric-value" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>{liveWinProb != null ? `${liveWinProb.toFixed(1)}%` : '--'}</span>
              {isActiveMatch && plan.lethal && (
                <Tag color="error" bordered={false} style={{ margin: 0, fontWeight: 700, fontSize: 11.5 }}>
                  <Flame size={12} weight="fill" style={{ marginRight: 3 }} />
                  发现斩杀线
                </Tag>
              )}
            </div>
            <div style={{ marginTop: 3, fontSize: 12, color: 'var(--hs-text-secondary)' }}>
              {status?.concede?.enabled
                ? `低胜率投降 < ${status.concede.threshold}%（连低 ${status.concede_detect?.streak ?? 0}/${status.concede.rounds}）`
                : 'AI 低胜率自动投降未开启'}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Real-Time Alert Strip (ONLY visible when any service/permission is NOT started) */}
      {unstartedServices.length > 0 && (
        <div className="hs-service-alert">
          <Space size={8} wrap>
            <Warning size={16} weight="fill" style={{ color: '#f59e0b' }} />
            <Text strong style={{ fontSize: 12.5 }}>
              实时检测 · {unstartedServices.length} 项服务未启动：
            </Text>
            {unstartedServices.map((svc) => (
              <Tag
                key={svc.key}
                bordered={false}
                color="warning"
                style={{ margin: 0, borderRadius: 7, fontWeight: 600, fontSize: 12 }}
              >
                {svc.label}
              </Tag>
            ))}
          </Space>
          {unstartedServices.some((s) => s.key.startsWith('perm_')) && onOpenInitPage && (
            <Button size="small" type="primary" ghost onClick={onOpenInitPage} style={{ borderRadius: 8 }}>
              前往授权向导 →
            </Button>
          )}
        </div>
      )}

      {/* Split Workspace: Left AI Strategy Route | Right Live Execution Terminal */}
      <div className="hs-cockpit-split">
        {/* Left: AI Strategy Route Visualizer */}
        <div className="hs-bezel">
          <div className="hs-bezel-inner" style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div className="hs-eyebrow">
                <Sparkle
                  size={15}
                  weight="fill"
                  style={{ color: advising ? 'var(--hs-emerald)' : 'var(--hs-accent)' }}
                />
                <span>HearthPilot 实时策略决策链</span>
              </div>
              <Space size={6}>
                {advising && (
                  <Tag bordered={false} color="success" style={{ margin: 0, fontSize: 11, borderRadius: 6 }}>
                    只读浮窗
                  </Tag>
                )}
                {isActiveMatch && plan.timestamp && (
                  <Text type="secondary" style={{ fontSize: 11.5, fontFamily: 'var(--hs-font-mono)' }}>
                    {plan.timestamp}
                  </Text>
                )}
              </Space>
            </div>

            {isActiveMatch && liveWinProb != null && (
              <div style={{ marginTop: 14 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 12,
                    marginBottom: 5,
                  }}
                >
                  <Text type="secondary">模型评估胜率 {plan.turn ? `· 第 ${plan.turn} 回合` : ''}</Text>
                  <Text strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {liveWinProb.toFixed(1)}%
                  </Text>
                </div>
                <Progress
                  percent={Number(liveWinProb.toFixed(1))}
                  showInfo={false}
                  strokeColor={
                    plan.lethal
                      ? '#ef4444'
                      : advising
                        ? '#10b981'
                        : liveWinProb >= 50
                          ? '#2563eb'
                          : '#f59e0b'
                  }
                  size="small"
                />
              </div>
            )}

            {isActiveMatch && plan.mulliganSummary && (
              <div
                style={{
                  marginTop: 12,
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: 'var(--hs-card-elevated)',
                  border: '1px solid var(--hs-shell-ring)',
                  fontSize: 12.5,
                }}
              >
                <Text type="secondary">起手换牌建议：</Text>
                <Text strong>{plan.mulliganSummary}</Text>
              </div>
            )}

            <div style={{ flex: 1 }}>
              {isActiveMatch && plan.steps.length > 0 ? (
                <div className="hs-route-chain">
                  {plan.steps.map((step, idx) => {
                    const isCurrent = idx === 0;
                    return (
                      <div
                        key={`${idx}-${step}`}
                        className={`hs-route-step ${isCurrent ? 'current' : ''} ${advising ? 'is-hint-mode' : ''}`}
                      >
                        <span className="hs-step-index">{idx + 1}</span>
                        <span style={{ flex: 1 }}>{step}</span>
                        {isCurrent && (
                          <Tag
                            color={advising ? 'success' : 'processing'}
                            bordered={false}
                            style={{ margin: 0, fontSize: 11, borderRadius: 6 }}
                          >
                            {advising ? '当前推荐' : '当前执行'}
                          </Tag>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="hs-strategy-empty">
                  <div
                    className="hs-strategy-empty-icon"
                    style={
                      advising
                        ? {
                            background: 'var(--hs-emerald-soft)',
                            color: 'var(--hs-emerald)',
                          }
                        : undefined
                    }
                  >
                    {advising ? <Eye size={24} weight="duotone" /> : <Sparkle size={24} weight="duotone" />}
                  </div>
                  <Text strong style={{ fontSize: 14.5 }}>
                    {advising ? '已开启只读 AI 提示，等待进入对局' : '等待进入我方出牌回合'}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12.5, marginTop: 4, maxWidth: 340 }}>
                    {advising
                      ? '开局后将在炉石窗口左上角显示透明推荐浮窗，并同步在此处展示完整步骤链。'
                      : '选好上方训练卡组后，可按需选择全自动操作或只读提示浮窗：'}
                  </Text>
                  {!advising && (
                    <div className="hs-strategy-empty-modes">
                      <div className="hs-strategy-empty-card">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12.5 }}>
                          <Play size={13} weight="fill" style={{ color: 'var(--hs-accent)' }} />
                          <span>开始挂机（操作）</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--hs-text-muted)', marginTop: 4 }}>
                          自动匹配、出牌、攻击与结算，浮窗同步展示操作日志。
                        </div>
                      </div>
                      <div className="hs-strategy-empty-card">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 12.5 }}>
                          <Sparkle size={13} weight="fill" style={{ color: 'var(--hs-emerald)' }} />
                          <span>开启 AI 提示（只读）</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--hs-text-muted)', marginTop: 4 }}>
                          完全不接管鼠标，仅在炉石左上角浮窗实时给出打法建议。
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Execution Terminal */}
        <div className="hs-bezel">
          <div className="hs-bezel-inner">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                marginBottom: 12,
              }}
            >
              <div className="hs-eyebrow">
                <TerminalWindow size={15} weight="bold" />
                <span>实时执行日志流 ({filteredLogs.length})</span>
              </div>

              <Space size={6} wrap>
                <Segmented
                  size="small"
                  value={logCategory}
                  onChange={(v) => setLogCategory(v as typeof logCategory)}
                  options={[
                    { label: '全部', value: 'ALL' },
                    { label: '策略', value: 'STRATEGY' },
                    { label: '执行', value: 'EXEC' },
                    { label: '告警', value: 'WARN' },
                  ]}
                />
                <Input
                  size="small"
                  allowClear
                  prefix={<MagnifyingGlass size={13} />}
                  placeholder="搜索…"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  style={{ width: 120, borderRadius: 7 }}
                />
                <Tooltip title="自动滚动到底部">
                  <Switch
                    size="small"
                    checked={autoScroll}
                    onChange={setAutoScroll}
                    checkedChildren="跟随"
                    unCheckedChildren="暂停"
                  />
                </Tooltip>
                <Tooltip title="复制最近日志">
                  <Button size="small" icon={<Copy size={13} />} onClick={handleCopyLogs} />
                </Tooltip>
                <Button size="small" type="text" onClick={onClearLocalLogs}>
                  清屏
                </Button>
              </Space>
            </div>

            <div className="hs-terminal" ref={terminalRef}>
              {filteredLogs.length === 0 ? (
                <div
                  style={{
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--hs-text-muted)',
                  }}
                >
                  暂无匹配的日志记录
                </div>
              ) : (
                filteredLogs.slice(-450).map((entry, idx) => {
                  const text = entry.clean || entry.msg || entry.text || '';
                  const ts = entry.t || entry.time || entry.ts || '--:--:--';
                  const lvl = (entry.eff_level || entry.level || 'INFO').toUpperCase();
                  const isStrategy = text.includes('[策略推荐]') || text.includes('[策略换牌]');
                  const isExec =
                    !isStrategy &&
                    (text.includes('[执行]') ||
                      text.includes('[操作确认]') ||
                      text.includes('[操作失败]') ||
                      text.includes('执行结果：') ||
                      text.includes('执行成功') ||
                      text.includes('推荐动作：'));
                  const rowCls = isStrategy
                    ? 'is-strategy'
                    : lvl === 'ERROR'
                      ? 'is-error'
                      : lvl === 'WARN'
                        ? 'is-warn'
                        : isExec
                          ? 'is-exec'
                          : '';

                  return (
                    <div key={entry.seq ?? `${idx}-${ts}`} className={`hs-log-row ${rowCls}`}>
                      <span style={{ color: 'var(--hs-text-muted)', flexShrink: 0 }}>{ts}</span>
                      <span
                        style={{
                          flexShrink: 0,
                          minWidth: 38,
                          fontWeight: 600,
                          color:
                            lvl === 'ERROR'
                              ? '#ef4444'
                              : lvl === 'WARN'
                                ? '#f59e0b'
                                : isStrategy
                                  ? 'var(--hs-accent)'
                                  : 'var(--hs-text-secondary)',
                        }}
                      >
                        {isStrategy ? 'AI' : lvl === 'INFO' ? 'EXEC' : lvl}
                      </span>
                      <span style={{ flex: 1 }}>{text}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Footer Hint */}
      <div
        style={{
          marginTop: 12,
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          fontSize: 11.5,
          color: 'var(--hs-text-muted)',
          paddingInline: 4,
        }}
      >
        <Space size={6}>
          <CheckCircle size={13.5} weight="fill" style={{ color: 'var(--hs-emerald)' }} />
          <span>
            {detectHostPlatform() === 'win32'
              ? '操作层 (Win32) 与策略层 (HearthPilot .NET + PyTorch) 解耦运行'
              : '操作层 (macOS Quartz) 与策略层 (HearthPilot .NET + PyTorch MPS) 解耦运行'}
          </span>
        </Space>
        <Space size={6}>
          <ShieldWarning size={13.5} />
          <span>随时按 {stopHotkeySpaced} 全局急停接管鼠标</span>
        </Space>
      </div>
    </div>
  );
};
