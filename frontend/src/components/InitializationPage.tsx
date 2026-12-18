import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Button,
  Select,
  Space,
  Steps,
  Tag,
  Typography,
} from 'antd';
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  Brain,
  CheckCircle,
  CloudArrowDown,
  CursorClick,
  Lock,
  MonitorPlay,
  Package,
  RocketLaunch,
  ShieldCheck,
  Sparkle,
  Sword,
  Warning,
} from '@phosphor-icons/react';
import { api, detectHostPlatform } from '../api';
import type { EnvStatusResponse, MacPermissionsState } from '../types';

const { Text, Title } = Typography;

interface InitializationPageProps {
  onComplete: (trainingOnly: boolean) => void;
  startInTrainingMode?: boolean;
}

const DEFAULT_MIRRORS = [
  {
    key: 'tuna',
    label: '清华大学开源软件镜像站 (TUNA · 国内推荐)',
    pypi_index: 'https://pypi.tuna.tsinghua.edu.cn/simple',
  },
  {
    key: 'ustc',
    label: '中国科学技术大学开源镜像站 (USTC)',
    pypi_index: 'https://pypi.mirrors.ustc.edu.cn/simple',
  },
  {
    key: 'official',
    label: '官方镜像源 (Official PyPI / NuGet / Microsoft / GitHub)',
    pypi_index: 'https://pypi.org/simple',
  },
];

type OnboardingMode = 'choose' | 'player' | 'training';

export const InitializationPage: React.FC<InitializationPageProps> = ({
  onComplete,
  startInTrainingMode = false,
}) => {
  const { message } = AntdApp.useApp();
  const isMac = detectHostPlatform() === 'darwin';
  const isWindows = detectHostPlatform() === 'win32';
  const [onboardingMode, setOnboardingMode] = useState<OnboardingMode>(
    startInTrainingMode ? 'training' : 'choose'
  );
  const trainingOnly = onboardingMode === 'training';
  const requiresPermissions = isMac && onboardingMode === 'player';

  const [envStatus, setEnvStatus] = useState<EnvStatusResponse | null>(null);
  const [perms, setPerms] = useState<MacPermissionsState>({
    accessibility: !isMac,
    screen: !isMac,
  });
  const [mirror, setMirror] = useState<string>('tuna');
  const [usingElectronIpc, setUsingElectronIpc] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [installingDeps, setInstallingDeps] = useState<boolean>(false);
  const [enteringCockpit, setEnteringCockpit] = useState<boolean>(false);
  const [ipcLogs, setIpcLogs] = useState<string[]>([]);
  const [ipcError, setIpcError] = useState<string | null>(null);
  const [requestedScreenOnce, setRequestedScreenOnce] = useState<boolean>(false);

  const logBoxRef = useRef<HTMLDivElement | null>(null);
  const hadUnreadyOnceRef = useRef<boolean>(false);
  const autoCompletedRef = useRef<boolean>(false);
  const probingRef = useRef<boolean>(false);
  const usingElectronIpcRef = useRef<boolean>(false);

  const finishSetup = useCallback(
    async (useIpc: boolean, asTraining = trainingOnly) => {
      setEnteringCockpit(true);
      try {
        if (useIpc && window.hsDesktop?.enterCockpit) {
          const res = await window.hsDesktop.enterCockpit(asTraining ? 'training' : undefined);
          if (!res.ok) {
            autoCompletedRef.current = false;
            return;
          }
        }
        onComplete(asTraining);
      } catch (err) {
        autoCompletedRef.current = false;
        message.error(err instanceof Error ? err.message : '进入炉石星舵失败');
      } finally {
        setEnteringCockpit(false);
      }
    },
    [message, onComplete, trainingOnly]
  );

  const probeAll = useCallback(async () => {
    if (probingRef.current) return null;
    probingRef.current = true;
    try {
      let nextEnv: EnvStatusResponse | null = null;
      let nextPerms: MacPermissionsState = {
        accessibility: !isMac,
        screen: !isMac,
      };
      // In Electron on macOS, always query Electron main process TCC status as source of truth
      if (isMac && onboardingMode !== 'training' && window.hsDesktop?.checkMacPermissions) {
        try {
          const p = await window.hsDesktop.checkMacPermissions();
          nextPerms = {
            accessibility: Boolean(p.accessibility),
            screen: Boolean(p.screen),
          };
        } catch {
          nextPerms = { accessibility: false, screen: false };
        }
      }

      try {
        const res = await api.getEnvStatus();
        nextEnv = res;
        usingElectronIpcRef.current = false;
        setUsingElectronIpc(false);
        if (isMac && !window.hsDesktop?.checkMacPermissions && res.permissions) {
          nextPerms = {
            accessibility: Boolean(res.permissions.accessibility),
            screen: Boolean(res.permissions.screen),
          };
        }
      } catch {
        if (window.hsDesktop?.probeEnv) {
          const ipcRes = await window.hsDesktop.probeEnv();
          nextEnv = ipcRes;
          usingElectronIpcRef.current = true;
          setUsingElectronIpc(true);
        }
      }

      if (nextEnv) setEnvStatus(nextEnv);
      setPerms(nextPerms);

      return { env: nextEnv, perms: nextPerms };
    } finally {
      probingRef.current = false;
    }
  }, [isMac, onboardingMode]);

  useEffect(() => {
    void probeAll();
  }, [probeAll]);

  useEffect(() => {
    if (!window.hsDesktop?.onEnvLog) return;
    return window.hsDesktop.onEnvLog((line) => {
      setIpcLogs((prev) => {
        const next = [...prev, line];
        return next.length > 400 ? next.slice(-400) : next;
      });
    });
  }, []);

  const logs = usingElectronIpc ? ipcLogs : envStatus?.installer?.logs || [];
  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [logs.length]);

  const isDepInstalling = Boolean(installingDeps || envStatus?.installer?.running);
  const permsReady = !requiresPermissions || (perms.accessibility && perms.screen);
  const opPythonReady = Boolean(
    envStatus?.ready ||
      envStatus?.pilot_ready ||
      envStatus?.components?.some((c) => c.key === 'op_python' && c.ready)
  );
  const depsReady = Boolean(trainingOnly ? envStatus?.pilot_ready ?? envStatus?.ready : envStatus?.ready);
  const allReady = onboardingMode !== 'choose' && permsReady && depsReady;
  useEffect(() => {
    if (onboardingMode === 'choose') return;
    if (!allReady) {
      if (envStatus) hadUnreadyOnceRef.current = true;
      return;
    }
    if ((!trainingOnly && !hadUnreadyOnceRef.current) || autoCompletedRef.current) return;
    autoCompletedRef.current = true;
    message.success(trainingOnly ? '训练环境已就绪，正在进入模型训练…' : '运行环境已就绪，正在进入炉石星舵主界面…');
    void finishSetup(usingElectronIpc, trainingOnly);
  }, [allReady, envStatus, finishSetup, message, onboardingMode, trainingOnly, usingElectronIpc]);
  const mirrorList = envStatus?.mirrors?.length ? envStatus.mirrors : DEFAULT_MIRRORS;
  const depError = ipcError || envStatus?.installer?.last_error || null;

  // Poll only while actively on Player/Training setup waiting on macOS TCC toggles or installer progress.
  const shouldPoll =
    onboardingMode !== 'choose' && (!permsReady || (isDepInstalling && !usingElectronIpc));
  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(() => {
      void probeAll();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [shouldPoll, probeAll]);

  const currentStep = (!permsReady ? 0 : !depsReady ? 1 : 2) - Number(trainingOnly);

  const handleSelectTrainingRole = async () => {
    let latestEnv = envStatus;
    if (!latestEnv) {
      const probed = await probeAll();
      latestEnv = probed?.env || null;
    }
    const canEnterTrainingDirectly = Boolean(
      latestEnv?.pilot_ready ||
        latestEnv?.ready ||
        latestEnv?.components?.some((c) => c.key === 'op_python' && c.ready)
    );
    if (canEnterTrainingDirectly) {
      autoCompletedRef.current = true;
      await finishSetup(usingElectronIpcRef.current, true);
      return;
    }
    setOnboardingMode('training');
  };

  const handleOpenPermission = async (kind: 'accessibility' | 'screen') => {
    if (kind === 'screen') setRequestedScreenOnce(true);
    try {
      if (window.hsDesktop?.requestMacPermission) {
        await window.hsDesktop.requestMacPermission(kind);
      }
      if (!usingElectronIpc) {
        await api.requestMacPermissions(kind);
      }
      message.info(
        kind === 'accessibility'
          ? '已打开「系统设置 → 辅助功能」，请打开「炉石星舵 (HearthStoneHelm)」开关（授权后会自动变绿）'
          : '已打开「系统设置 → 录屏与系统录音」，请打开「炉石星舵 (HearthStoneHelm)」开关（如系统提示需重启，点「重启应用使权限生效」即可）'
      );
    } catch {
      message.warning('请手动打开「系统设置 → 隐私与安全性」勾选对应权限');
    }
  };

  const handleRelaunch = async () => {
    if (window.hsDesktop?.relaunchApp) {
      await window.hsDesktop.relaunchApp();
    } else {
      message.info('请退出并重新打开「炉石星舵」客户端以使屏幕录制权限生效');
    }
  };

  const handleInstallDeps = async (boxOnly = false) => {
    if (!permsReady) {
      message.warning('请先完成第 1 步系统权限授权，再下载运行依赖');
      return;
    }
    setIpcError(null);
    if (usingElectronIpcRef.current && window.hsDesktop?.installEnv) {
      setInstallingDeps(true);
      setIpcLogs([
        `>>> 已选择镜像源 (${mirror})，开始安装${boxOnly ? ' Windows 盒子模式运行依赖' : '操作层与 HearthPilot 环境'}…`,
      ]);
      try {
        const res = await window.hsDesktop.installEnv(mirror, boxOnly);
        await probeAll();
        if (!res.ready && res.error) {
          setIpcError(res.error);
          message.error(`依赖安装未完全通过：${res.error}`);
        } else if (res.ready) {
          message.success(
            boxOnly ? 'Windows 盒子模式运行依赖已安装完成！' : '核心运行与推理依赖已全部安装完成！'
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setIpcError(msg);
        message.error(msg);
      } finally {
        setInstallingDeps(false);
      }
      return;
    }

    setInstallingDeps(true);
    try {
      const res = await api.installEnv(mirror, false, boxOnly);
      if (!res.ok) {
        message.error(res.error || '启动依赖安装失败');
      } else {
        message.info(res.message || '已开始下载与配置运行环境');
        await probeAll();
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : '请求异常');
    } finally {
      setInstallingDeps(false);
    }
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await probeAll();
      message.success('已重新检测全部授权与依赖状态');
    } finally {
      setRefreshing(false);
    }
  };

  const components = envStatus?.components || [];
  const isCompOptional = (c: { key?: string; optional?: boolean }) =>
    trainingOnly ? c.key === 'uv' && Boolean(c.optional) : Boolean(c.optional);
  const missingDeps = components.filter((c) => !c.ready && !isCompOptional(c));

  if (onboardingMode === 'choose') {
    return (
      <div style={{ maxWidth: 920, margin: '28px auto 40px' }}>
        <div className="hs-bezel">
          <div className="hs-bezel-inner" style={{ padding: '32px 32px 34px' }}>
            <div style={{ textAlign: 'center', marginBottom: 28 }}>
              <div className="hs-eyebrow" style={{ justifyContent: 'center' }}>
                <RocketLaunch size={14} weight="bold" />
                <span>欢迎使用炉石星舵 · 请选择使用方式</span>
              </div>
              <Title level={3} style={{ margin: '10px 0 8px', letterSpacing: '-0.02em' }}>
                今天你想用炉石星舵做什么？
              </Title>
              <Text type="secondary" style={{ fontSize: 13.5 }}>
                不同使用场景所需权限与环境不同，选择后将直接进入对应流程
              </Text>
            </div>

            <div className="hs-role-picker-grid">
              {/* Option 1: Hearthstone Player */}
              <div
                className="hs-role-card is-player"
                role="button"
                tabIndex={0}
                onClick={() => setOnboardingMode('player')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setOnboardingMode('player');
                  }
                }}
              >
                <div className="hs-role-card-top">
                  <div className="hs-role-icon is-player">
                    <Sword size={24} weight="duotone" />
                  </div>
                  <Tag bordered={false} color="processing" style={{ margin: 0, fontWeight: 600 }}>
                    选项 1 · 游戏玩家
                  </Tag>
                </div>

                <Title level={4} style={{ margin: '14px 0 8px', fontSize: 17 }}>
                  我是玩家，想直接开始《炉石传说》游戏
                </Title>
                <Text type="secondary" style={{ fontSize: 13, lineHeight: 1.65 }}>
                  支持只读 AI 实时出牌提示浮窗与全自动天梯挂机。进入后将引导完成
                  {isMac ? '系统权限授权（辅助功能、屏幕录制）与' : ''}游戏运行环境配置。
                </Text>

                <div className="hs-role-feature-list">
                  <span>• {isMac ? '需开启 macOS 辅助功能与录屏权限' : '支持 HearthPilot 推理与炉石盒子模式'}</span>
                  <span>• 自动识别手牌场面、实时推荐整回合最优路线</span>
                  <span>• 内置真人化轨迹与定时停机守护</span>
                </div>

                <Button
                  type="primary"
                  size="large"
                  block
                  icon={<ArrowRight size={16} weight="bold" />}
                  iconPosition="end"
                  style={{ marginTop: 'auto', borderRadius: 11, fontWeight: 700, height: 44 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOnboardingMode('player');
                  }}
                >
                  进入玩家初始化引导
                </Button>
              </div>

              {/* Option 2: Model Training Enthusiast */}
              <div
                className="hs-role-card is-trainer"
                role="button"
                tabIndex={0}
                onClick={() => void handleSelectTrainingRole()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleSelectTrainingRole();
                  }
                }}
              >
                <div className="hs-role-card-top">
                  <div className="hs-role-icon is-trainer">
                    <Brain size={24} weight="duotone" />
                  </div>
                  <Tag bordered={false} color="success" style={{ margin: 0, fontWeight: 600 }}>
                    选项 2 · 模型训练
                  </Tag>
                </div>

                <Title level={4} style={{ margin: '14px 0 8px', fontSize: 17 }}>
                  我是炉石 AI 模型训练爱好者，直接开始模型训练
                </Title>
                <Text type="secondary" style={{ fontSize: 13, lineHeight: 1.65 }}>
                  无需开启炉石游戏窗口权限与键鼠控制环境，免去前置游戏初始化步骤，直接进入本地自博弈模型训练与配对评测工作台。
                </Text>

                <div className="hs-role-feature-list">
                  <span>• 跳过辅助功能与屏幕录制权限授权</span>
                  <span>• 导入任意卡组码本地 GPU/MPS 离线自博弈微调</span>
                  <span>• 支持断点暂停恢复、同种子配对评测与收敛曲线</span>
                </div>

                <Button
                  size="large"
                  block
                  loading={enteringCockpit}
                  icon={<Sparkle size={16} weight="fill" />}
                  style={{
                    marginTop: 'auto',
                    borderRadius: 11,
                    fontWeight: 700,
                    height: 44,
                    borderColor: 'var(--hs-emerald)',
                    color: 'var(--hs-emerald)',
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleSelectTrainingRole();
                  }}
                >
                  {envStatus?.pilot_ready
                    ? '环境已就绪 · 直接开始模型训练'
                    : opPythonReady
                      ? '跳过游戏权限 · 直接进入模型训练'
                      : '仅配置训练环境并开始训练'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 940, margin: '12px auto 36px' }}>
      <div className="hs-bezel">
        <div className="hs-bezel-inner" style={{ padding: '26px 28px' }}>
          {/* Header */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 12,
              marginBottom: 20,
            }}
          >
            <div>
              <div className="hs-eyebrow">
                <RocketLaunch size={14} weight="bold" />
                <span>{trainingOnly ? '模型训练环境准备' : '新手引导 · 玩家模式初始化'}</span>
              </div>
              <Title level={4} style={{ margin: '6px 0 4px' }}>
                {trainingOnly ? '准备 HearthPilot 本地模型训练环境' : '欢迎使用炉石星舵（HearthStoneHelm）'}
              </Title>
              <Text type="secondary" style={{ fontSize: 13 }}>
                {trainingOnly ? (
                  '无需授予游戏键鼠或录屏权限，完成训练依赖安装后将自动进入模型训练工作台。'
                ) : isWindows ? (
                  <>
                    选择镜像源并安装所需运行环境（<strong>仅用炉石盒子</strong>可跳过 HearthPilot 推理依赖），就绪后即可进入主界面。
                  </>
                ) : (
                  <>
                    按顺序完成 <strong>① 系统权限授权</strong> → <strong>② 一键下载运行与推理依赖</strong>，全部绿灯后即可自动进入主界面。
                  </>
                )}
              </Text>
            </div>

            <Space size={8} wrap>
              <Button
                icon={<ArrowLeft size={14} />}
                disabled={isDepInstalling || enteringCockpit}
                onClick={() => setOnboardingMode('choose')}
              >
                重新选择身份
              </Button>
              <Button
                icon={<ArrowsClockwise size={15} />}
                loading={refreshing}
                onClick={() => void handleManualRefresh()}
              >
                重新检测状态
              </Button>
            </Space>
          </div>

          {/* 3-Step Onboarding Progress */}
          <div
            style={{
              padding: '14px 18px',
              borderRadius: 12,
              background: 'var(--hs-card-elevated)',
              border: '1px solid var(--hs-shell-ring)',
              marginBottom: 18,
            }}
          >
            <Steps
              size="small"
              current={currentStep}
              items={[
                ...(!trainingOnly ? [{
                  title: isMac ? '授予系统权限' : '系统权限检查',
                  description: permsReady ? '已授权通过' : '辅助功能与屏幕录制',
                  status: permsReady ? 'finish' as const : 'process' as const,
                }] : []),
                {
                  title: trainingOnly ? '安装训练依赖' : '下载运行与推理依赖',
                  description: depsReady
                    ? '全部组件就绪'
                    : isDepInstalling
                      ? '正在下载配置…'
                      : permsReady
                        ? '选择镜像源一键安装'
                        : '待第 1 步授权后解锁',
                  status: depsReady ? 'finish' : permsReady ? 'process' : 'wait',
                },
                {
                  title: trainingOnly ? '进入模型训练' : '进入炉石星舵主界面',
                  description: allReady ? '准备就绪' : '环境就绪后进入',
                  status: allReady ? 'finish' : 'wait',
                },
              ]}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* STEP 1: macOS System Permissions */}
            {requiresPermissions && (
              <div
                style={{
                  padding: '18px 20px',
                  borderRadius: 14,
                  background: 'var(--hs-card-elevated)',
                  border: `1px solid ${
                    permsReady ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.5)'
                  }`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                    marginBottom: 14,
                  }}
                >
                  <Space size={10} align="center">
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: permsReady
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'rgba(245, 158, 11, 0.14)',
                        color: permsReady ? '#10b981' : '#f59e0b',
                      }}
                    >
                      {permsReady ? (
                        <CheckCircle size={20} weight="fill" />
                      ) : (
                        <ShieldCheck size={20} weight="duotone" />
                      )}
                    </div>
                    <div>
                      <Space size={8} align="center">
                        <Text strong style={{ fontSize: 15 }}>
                          第 1 步 · 授予 macOS 系统权限
                        </Text>
                        <Tag
                          bordered={false}
                          color={permsReady ? 'success' : 'warning'}
                          style={{ margin: 0 }}
                        >
                          {permsReady ? '已全部授权' : '待授权'}
                        </Tag>
                      </Space>
                      <div style={{ fontSize: 12.5, color: 'var(--hs-text-secondary)', marginTop: 2 }}>
                        需要开启以下两项 macOS 隐私权限，才能控制炉石出牌并读取无遮挡窗口画面。
                      </div>
                    </div>
                  </Space>

                  {!permsReady && requestedScreenOnce && !perms.screen && (
                    <Button
                      size="small"
                      icon={<ArrowsClockwise size={14} />}
                      onClick={() => void handleRelaunch()}
                    >
                      重启应用使权限生效
                    </Button>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* 1A: Accessibility */}
                  <div
                    style={{
                      padding: '13px 15px',
                      borderRadius: 11,
                      background: 'var(--hs-card-bg)',
                      border: `1px solid ${
                        perms.accessibility
                          ? 'rgba(16, 185, 129, 0.28)'
                          : 'var(--hs-shell-ring)'
                      }`,
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 240 }}>
                      <CursorClick
                        size={18}
                        weight="duotone"
                        style={{
                          color: perms.accessibility ? '#10b981' : '#f59e0b',
                          marginTop: 2,
                          flexShrink: 0,
                        }}
                      />
                      <div>
                        <Space size={8}>
                          <Text strong style={{ fontSize: 13.5 }}>
                            1.1 辅助功能权限（原生鼠标点击与出牌拖拽）
                          </Text>
                          <Tag
                            bordered={false}
                            color={perms.accessibility ? 'success' : 'warning'}
                            style={{ margin: 0, fontSize: 11.5 }}
                          >
                            {perms.accessibility ? '已授权' : '未授权'}
                          </Tag>
                        </Space>
                        <div style={{ fontSize: 12, color: 'var(--hs-text-secondary)', marginTop: 3 }}>
                          {perms.accessibility
                            ? '已授权通过，可正常执行出牌拖拽、随从攻击与 Ctrl+Q 急停。'
                            : '点击右侧按钮 → 在「系统设置 → 隐私与安全性 → 辅助功能」中打开「炉石星舵 (HearthStoneHelm)」开关。'}
                        </div>
                      </div>
                    </div>

                    {!perms.accessibility && (
                      <Button
                        type="primary"
                        icon={<CursorClick size={15} weight="bold" />}
                        onClick={() => void handleOpenPermission('accessibility')}
                      >
                        去开启辅助功能
                      </Button>
                    )}
                  </div>

                  {/* 1B: Screen Recording */}
                  <div
                    style={{
                      padding: '13px 15px',
                      borderRadius: 11,
                      background: 'var(--hs-card-bg)',
                      border: `1px solid ${
                        perms.screen
                          ? 'rgba(16, 185, 129, 0.28)'
                          : 'var(--hs-shell-ring)'
                      }`,
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 240 }}>
                      <MonitorPlay
                        size={18}
                        weight="duotone"
                        style={{
                          color: perms.screen ? '#10b981' : '#f59e0b',
                          marginTop: 2,
                          flexShrink: 0,
                        }}
                      />
                      <div>
                        <Space size={8}>
                          <Text strong style={{ fontSize: 13.5 }}>
                            1.2 屏幕录制权限（炉石窗口识别与无遮挡截屏）
                          </Text>
                          <Tag
                            bordered={false}
                            color={perms.screen ? 'success' : 'warning'}
                            style={{ margin: 0, fontSize: 11.5 }}
                          >
                            {perms.screen ? '已授权' : '未授权'}
                          </Tag>
                        </Space>
                        <div style={{ fontSize: 12, color: 'var(--hs-text-secondary)', marginTop: 3 }}>
                          {perms.screen
                            ? '已授权通过，可在无遮挡后台精准读取炉石界面与结算按钮。'
                            : '点击右侧按钮 → 在「系统设置 → 隐私与安全性 → 录屏与系统录音」中打开「炉石星舵 (HearthStoneHelm)」开关；如系统弹窗提示「退出并重新打开」，直接允许即可。'}
                        </div>
                      </div>
                    </div>

                    {!perms.screen && (
                      <Button
                        type="primary"
                        icon={<MonitorPlay size={15} weight="bold" />}
                        onClick={() => void handleOpenPermission('screen')}
                      >
                        去开启屏幕录制
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Runtime & HearthPilot Dependencies */}
            <div
              style={{
                padding: '18px 20px',
                borderRadius: 14,
                background: 'var(--hs-card-elevated)',
                opacity: permsReady ? 1 : 0.72,
                border: `1px solid ${
                  depsReady
                    ? 'rgba(16, 185, 129, 0.35)'
                    : permsReady
                      ? 'rgba(59, 130, 246, 0.45)'
                      : 'var(--hs-shell-ring)'
                }`,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 260 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: depsReady
                        ? 'rgba(16, 185, 129, 0.14)'
                        : permsReady
                          ? 'rgba(37, 99, 235, 0.12)'
                          : 'rgba(148, 163, 184, 0.14)',
                      color: depsReady ? '#10b981' : permsReady ? 'var(--hs-accent)' : '#94a3b8',
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  >
                    {depsReady ? (
                      <CheckCircle size={20} weight="fill" />
                    ) : permsReady ? (
                      <Package size={20} weight="duotone" />
                    ) : (
                      <Lock size={18} weight="duotone" />
                    )}
                  </div>
                  <div>
                    <Space size={8} align="center">
                      <Text strong style={{ fontSize: 15 }}>
                        {trainingOnly ? '下载并配置 HearthPilot 训练依赖' : '第 2 步 · 下载并配置运行与推理依赖'}
                      </Text>
                      <Tag
                        bordered={false}
                        color={
                          depsReady
                            ? 'success'
                            : isDepInstalling
                              ? 'processing'
                              : permsReady
                                ? 'warning'
                                : 'default'
                        }
                        style={{ margin: 0 }}
                      >
                        {depsReady
                          ? '全部就绪'
                          : isDepInstalling
                            ? '正在下载配置…'
                            : !permsReady
                              ? '等待第 1 步授权'
                              : `待安装 (${missingDeps.length || 5} 项)`}
                      </Tag>
                    </Space>
                    <div style={{ marginTop: 4, fontSize: 12.5, color: 'var(--hs-text-secondary)' }}>
                      {depsReady
                        ? envStatus?.summary
                        : !permsReady
                          ? '请先完成上方第 1 步系统权限授权，通过后将自动解锁镜像源选择与一键下载。'
                          : '自动配置操作层 Python 3.12 虚拟环境、HearthPilot 推理框架（PyTorch）、.NET 10 SDK、FasterStone 模拟器与模型权重。'}
                    </div>
                  </div>
                </div>

                {(!depsReady || (isWindows && !envStatus?.pilot_ready)) && (
                  <Space size={8} wrap>
                    <Select
                      size="middle"
                      value={mirror}
                      disabled={!permsReady || isDepInstalling}
                      onChange={setMirror}
                      style={{ minWidth: 255 }}
                      options={mirrorList.map((m) => ({
                        value: m.key,
                        label: m.label,
                      }))}
                    />
                    {isWindows && !trainingOnly && !depsReady && (
                      <Button disabled={isDepInstalling} onClick={() => void handleInstallDeps(true)}>
                        仅安装盒子模式
                      </Button>
                    )}
                    <Button
                      type="primary"
                      disabled={!permsReady}
                      icon={<CloudArrowDown size={16} weight="bold" />}
                      loading={isDepInstalling}
                      onClick={() => void handleInstallDeps()}
                    >
                      {isDepInstalling ? '正在自动安装…' : isWindows ? '安装 HearthPilot 环境' : '一键下载并安装依赖'}
                    </Button>
                  </Space>
                )}
              </div>

              {/* Per-component live checklist */}
              {components.length > 0 && (!depsReady || (isWindows && !envStatus?.pilot_ready)) && (
                <div
                  style={{
                    marginTop: 12,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                    gap: 8,
                  }}
                >
                  {components.map((comp) => (
                    <div
                      key={comp.key}
                      title={comp.detail || comp.label}
                      style={{
                        padding: '8px 11px',
                        borderRadius: 9,
                        background: 'var(--hs-card-bg)',
                        border: '1px solid var(--hs-shell-ring)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                        fontSize: 12,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{comp.label}</span>
                        <Tag
                          bordered={false}
                          color={comp.ready ? 'success' : isCompOptional(comp) ? 'default' : 'warning'}
                          style={{ margin: 0, fontSize: 11, flexShrink: 0 }}
                        >
                          {comp.ready ? '就绪' : isCompOptional(comp) ? '可选' : '待下载'}
                        </Tag>
                      </div>
                      {!comp.ready && comp.detail && (
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--hs-text-secondary)',
                            wordBreak: 'break-word',
                          }}
                        >
                          {comp.detail}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {depError && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginTop: 12, borderRadius: 10 }}
                  message={`依赖安装遇到问题：${depError}`}
                  description={
                    isWindows
                      ? '可切换其他镜像源（清华 TUNA / 中科大 USTC / 官方源）后重试「仅安装盒子模式」或「安装 HearthPilot 环境」。'
                      : '可切换其他镜像源（清华 TUNA / 中科大 USTC / 官方源）后再次点击「一键下载并安装依赖」。'
                  }
                />
              )}

              {(isDepInstalling || logs.length > 0) && (
                <div
                  ref={logBoxRef}
                  style={{
                    marginTop: 12,
                    maxHeight: 200,
                    overflowY: 'auto',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#0b0f17',
                    color: '#e2e8f0',
                    fontFamily: 'var(--hs-font-mono)',
                    fontSize: 11.5,
                    lineHeight: 1.55,
                  }}
                >
                  {logs.map((line, i) => (
                    <div key={`${i}-${line.slice(0, 16)}`}>{line}</div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer CTA */}
          <div
            style={{
              marginTop: 22,
              paddingTop: 16,
              borderTop: '1px solid var(--hs-shell-ring)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {allReady ? (
                <>
                  <CheckCircle size={16} weight="fill" style={{ color: '#10b981' }} />
                  <Text style={{ fontSize: 13, color: '#10b981', fontWeight: 600 }}>
                    {trainingOnly ? '训练环境已就绪' : '授权与依赖已全部完成，正在进入炉石星舵主界面！'}
                  </Text>
                </>
              ) : (
                <>
                  <Warning size={16} weight="fill" style={{ color: '#f59e0b' }} />
                  <Text type="secondary" style={{ fontSize: 12.5 }}>
                    {trainingOnly
                      ? '安装完成后将自动进入训练页。'
                      : !permsReady
                      ? '第 1 步：请先开启上方两项 macOS 系统权限。'
                      : isWindows
                        ? '第 2 步：点击「仅安装盒子模式」或「安装 HearthPilot 环境」，就绪后自动进入主界面。'
                        : '第 2 步：点击「一键下载并安装依赖」，全部就绪后自动进入主界面。'}
                  </Text>
                </>
              )}
            </div>

            <Space size={10} wrap>
              {trainingOnly && opPythonReady && !depsReady && (
                <Button
                  size="large"
                  loading={enteringCockpit}
                  onClick={() => void finishSetup(usingElectronIpc, true)}
                  style={{ borderRadius: 11, fontWeight: 600 }}
                >
                  先进入模型训练页
                </Button>
              )}
              <Button
                type="primary"
                size="large"
                disabled={!allReady}
                loading={enteringCockpit}
                icon={<ArrowRight size={17} weight="bold" />}
                onClick={() => void finishSetup(usingElectronIpc, trainingOnly)}
                style={{ borderRadius: 11, fontWeight: 700, paddingInline: 24 }}
              >
                {trainingOnly ? '进入模型训练' : '进入炉石星舵主界面'}
              </Button>
            </Space>
          </div>
        </div>
      </div>
    </div>
  );
};
