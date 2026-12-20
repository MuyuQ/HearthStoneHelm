import React, { useMemo, useState } from 'react';
import {
  Button,
  Empty,
  Progress,
  Segmented,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import {
  ArrowRight,
  ArrowsClockwise,
  Brain,
  ChartBar,
  Copy,
  Cube,
  Eye,
  Pause,
  Play,
  Plus,
  Stop,
  TerminalWindow,
} from '@phosphor-icons/react';
import dayjs from 'dayjs';
import type { EvaluationJobSummary, TrainingJobSummary } from '../types';
import { JobRecordActions } from './JobRecordActions';
import { useListPagination } from './ListPagination';

const { Text } = Typography;

function formatDurationCompact(sec: number): string {
  if (!sec || sec <= 0) return '—';
  const total = Math.max(0, Math.floor(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}小时${String(m).padStart(2, '0')}分`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatTimestamp(ts: number): string {
  if (!ts || ts <= 0) return '—';
  return dayjs.unix(ts).format('YYYY-MM-DD HH:mm');
}

function trainStatusColor(status: string): string {
  switch (status) {
    case 'running':
      return 'processing';
    case 'paused':
      return 'warning';
    case 'completed':
      return 'success';
    case 'failed':
      return 'error';
    default:
      return 'default';
  }
}

function evalStatusColor(job: EvaluationJobSummary): string {
  if (job.status === 'running') return 'processing';
  if (job.status === 'failed') return 'error';
  if (job.status === 'stopped') return 'default';
  if (job.verdict === 'improved') return 'success';
  if (job.verdict === 'regressed') return 'warning';
  return 'blue';
}

function evalBadgeText(job: EvaluationJobSummary): string {
  if (job.status === 'running') return `评测中 ${job.percent}%`;
  if (job.status === 'failed') return '评测失败';
  if (job.status === 'stopped') return '已停止';
  return job.verdict_label || '已完成';
}

export interface TrainingJobsListViewProps {
  jobs: TrainingJobSummary[];
  loading: boolean;
  isAnyBusy: boolean;
  pausingTrain: boolean;
  resumingTrain: boolean;
  stoppingTrain: boolean;
  onRefresh: () => void;
  onNewTraining: () => void;
  onOpenLiveMonitor: () => void;
  onPauseTraining: () => void;
  onStopTraining: () => void;
  onResumeJob: (job: TrainingJobSummary) => void;
  onReuseParams: (job: TrainingJobSummary) => void;
  onEvalJob: (job: TrainingJobSummary) => void;
  onInspectModel: (modelId: string) => void;
  onViewLogs: (job: TrainingJobSummary) => void;
}

export const TrainingJobsListView: React.FC<TrainingJobsListViewProps> = ({
  jobs,
  loading,
  isAnyBusy,
  pausingTrain,
  resumingTrain,
  stoppingTrain,
  onRefresh,
  onNewTraining,
  onOpenLiveMonitor,
  onPauseTraining,
  onStopTraining,
  onResumeJob,
  onReuseParams,
  onEvalJob,
  onInspectModel,
  onViewLogs,
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'completed' | 'other'>('all');

  const counts = useMemo(() => {
    let running = 0;
    let paused = 0;
    let completed = 0;
    let other = 0;
    for (const j of jobs) {
      if (j.status === 'running') running += 1;
      else if (j.status === 'paused') paused += 1;
      else if (j.status === 'completed') completed += 1;
      else other += 1;
    }
    return { total: jobs.length, running, paused, completed, other };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    if (filter === 'all') return jobs;
    if (filter === 'active') return jobs.filter((j) => j.status === 'running' || j.status === 'paused');
    if (filter === 'completed') return jobs.filter((j) => j.status === 'completed');
    return jobs.filter((j) => j.status === 'stopped' || j.status === 'failed');
  }, [jobs, filter]);
  const { rows: pageJobs, pagination, resetPage } = useListPagination(filteredJobs);

  return (
    <div className="hs-bezel">
      <div className="hs-bezel-inner">
        <div className="hs-task-list-header">
          <div>
            <div className="hs-eyebrow">
              <Brain size={15} weight="bold" style={{ color: 'var(--hs-accent)' }} />
              <span>训练任务列表 ({counts.total})</span>
              {counts.running > 0 && (
                <Tag bordered={false} color="processing" style={{ margin: 0, borderRadius: 999 }}>
                  进行中 {counts.running}
                </Tag>
              )}
              {counts.paused > 0 && (
                <Tag bordered={false} color="warning" style={{ margin: 0, borderRadius: 999 }}>
                  已暂停 {counts.paused}
                </Tag>
              )}
            </div>
            <Text type="secondary" style={{ fontSize: 12.5, display: 'block', marginTop: 4 }}>
              查看所有模型训练任务状态、关键参数与最新指标，点击右侧操作按钮可进入实时监控、恢复训练、发起评测或复用参数新建任务
            </Text>
          </div>

          <Space size={10} wrap>
            <Segmented
              size="small"
              value={filter}
              onChange={(v) => {
                setFilter(v as typeof filter);
                resetPage();
              }}
              options={[
                { value: 'all', label: `全部 (${counts.total})` },
                { value: 'active', label: `进行中/暂停 (${counts.running + counts.paused})` },
                { value: 'completed', label: `已完成 (${counts.completed})` },
                { value: 'other', label: `已停止/失败 (${counts.other})` },
              ]}
            />
            <Button
              size="middle"
              icon={<ArrowsClockwise size={14} />}
              loading={loading}
              onClick={onRefresh}
            >
              刷新
            </Button>
            <Button
              type="primary"
              size="middle"
              icon={<Plus size={15} weight="bold" />}
              onClick={onNewTraining}
              style={{ fontWeight: 600, borderRadius: 9 }}
            >
              新建训练任务
            </Button>
          </Space>
        </div>

        {filteredJobs.length === 0 ? (
          <div style={{ padding: '48px 16px' }}>
            <Empty
              description={
                <span style={{ color: 'var(--hs-text-muted)', fontSize: 13 }}>
                  {jobs.length === 0
                    ? '暂无训练任务记录，点击下方按钮即可配置卡组并启动首次神经网络训练'
                    : '当前筛选条件下没有匹配的训练任务'}
                </span>
              }
            >
              {jobs.length === 0 && (
                <Button
                  type="primary"
                  icon={<Plus size={15} weight="bold" />}
                  onClick={onNewTraining}
                  style={{ fontWeight: 600, borderRadius: 9 }}
                >
                  新建训练任务
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <div className="hs-task-card-list">
            {pageJobs.map((job) => {
              const latestPg = job.latest_metrics?.pg_loss;
              const latestVf = job.latest_metrics?.vf_loss;
              const latestEnt = job.latest_metrics?.entropy;
              const isRunning = job.status === 'running';
              const isPaused = job.status === 'paused';

              return (
                <div
                  key={job.run_id}
                  className={`hs-task-card ${
                    isRunning ? 'is-running' : isPaused ? 'is-paused' : ''
                  }`}
                >
                  {/* Card Top Header */}
                  <div className="hs-task-card-top">
                    <Space size={8} wrap align="center">
                      <Text strong style={{ fontSize: 15 }}>
                        {job.display_name}
                      </Text>
                      <Tag
                        bordered={false}
                        color={trainStatusColor(job.status)}
                        style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}
                      >
                        {job.status_label}
                      </Tag>
                      <Tag bordered={false} style={{ margin: 0, borderRadius: 999 }}>
                        {job.mode_label} · {job.device.toUpperCase()}
                      </Tag>
                      {job.is_active_inference && (
                        <Tag bordered={false} color="success" style={{ margin: 0, borderRadius: 999 }}>
                          当前推理模型
                        </Tag>
                      )}
                      {job.eval_summary && job.eval_summary.delta_pp !== null && (
                        <Tooltip
                          title={`最新配对评测（${job.eval_summary.valid_games} 局）：${job.eval_summary.before_winrate?.toFixed(1)}% → ${job.eval_summary.after_winrate?.toFixed(1)}%`}
                        >
                          <Tag
                            bordered={false}
                            color={
                              job.eval_summary.delta_pp > 0
                                ? 'success'
                                : job.eval_summary.delta_pp < 0
                                  ? 'warning'
                                  : 'blue'
                            }
                            style={{ margin: 0, borderRadius: 999, fontFamily: 'var(--hs-font-mono)' }}
                          >
                            评测 {job.eval_summary.delta_pp >= 0 ? '+' : ''}
                            {job.eval_summary.delta_pp.toFixed(1)} pp
                          </Tag>
                        </Tooltip>
                      )}
                    </Space>

                    <Space size={12} style={{ fontSize: 12, color: 'var(--hs-text-muted)' }}>
                      <span>创建于 {formatTimestamp(job.created_at)}</span>
                      <span>耗时 {formatDurationCompact(job.elapsed_sec)}</span>
                    </Space>
                  </div>

                  {/* Progress Bar for active/paused/incomplete runs */}
                  {(isRunning || isPaused || job.completed_rounds < job.total_rounds) && (
                    <div className="hs-task-progress-row">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          fontSize: 12.5,
                          marginBottom: 4,
                        }}
                      >
                        <Text type="secondary">
                          {isRunning
                            ? job.current_text || `${job.stage_label || '训练中'}…`
                            : isPaused
                              ? `已保存断点，下次将从第 ${job.completed_rounds + 1} / ${job.total_rounds} 轮继续`
                              : `已保存 ${job.completed_rounds} / ${job.total_rounds} 轮权重`}
                        </Text>
                        <Text strong style={{ fontFamily: 'var(--hs-font-mono)', fontSize: 12 }}>
                          {job.completed_rounds} / {job.total_rounds} 轮 · {job.percent}%
                        </Text>
                      </div>
                      <Progress
                        percent={job.percent}
                        size="small"
                        showInfo={false}
                        status={isRunning ? 'active' : job.status === 'failed' ? 'exception' : 'normal'}
                      />
                    </div>
                  )}

                  {/* Key Parameters Grid */}
                  <div className="hs-task-params-grid">
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">主练卡组</span>
                      <Text strong ellipsis={{ tooltip: job.primary_deck_label }} style={{ fontSize: 13 }}>
                        {job.primary_deck_label}
                      </Text>
                    </div>
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">对手配置</span>
                      <Text strong ellipsis={{ tooltip: job.opponent_label }} style={{ fontSize: 13 }}>
                        {job.opponent_label}
                      </Text>
                    </div>
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">起始权重</span>
                      <Text
                        strong
                        ellipsis={{ tooltip: job.start_model_name || job.start_model_id }}
                        style={{ fontSize: 13 }}
                      >
                        {job.start_model_name || job.start_model_id || '官方基线权重'}
                      </Text>
                    </div>
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">计划规模与预算</span>
                      <Text strong style={{ fontSize: 13, fontFamily: 'var(--hs-font-mono)' }}>
                        {job.completed_rounds}/{job.total_rounds}轮
                        {job.games_per_round > 0 ? ` · ${job.games_per_round}局/轮` : ''}
                        {job.total_games > 0 ? ` · 共${job.total_games}局` : ''}
                        {` · ${job.budget_minutes}m`}
                      </Text>
                    </div>
                  </div>

                  {/* Secondary Hyperparams / Loss Strip + Action Buttons */}
                  <div className="hs-task-card-footer">
                    <Space size={10} wrap style={{ fontSize: 12, color: 'var(--hs-text-muted)' }}>
                      <span style={{ fontFamily: 'var(--hs-font-mono)' }}>
                        LR {job.lr.toExponential(0)} · K={job.rollout_k}
                      </span>
                      {latestPg !== undefined && latestVf !== undefined && (
                        <span style={{ fontFamily: 'var(--hs-font-mono)' }}>
                          pg_loss {Number(latestPg).toFixed(4)} · vf_loss {Number(latestVf).toFixed(4)}
                          {latestEnt !== undefined ? ` · ent ${Number(latestEnt).toFixed(3)}` : ''}
                        </span>
                      )}
                      {job.error && (
                        <Text type="danger" style={{ fontSize: 12 }}>
                          错误：{job.error}
                        </Text>
                      )}
                    </Space>

                    <Space size={8} wrap>
                      {isRunning ? (
                        <>
                          <Button
                            type="primary"
                            size="small"
                            icon={<Eye size={14} weight="bold" />}
                            onClick={onOpenLiveMonitor}
                          >
                            进入实时监控
                          </Button>
                          <Button
                            size="small"
                            icon={<Pause size={13} weight="fill" />}
                            loading={pausingTrain}
                            disabled={Boolean(job.pause_requested)}
                            onClick={onPauseTraining}
                          >
                            {job.pause_requested ? '等待暂停' : '暂停'}
                          </Button>
                          <Button
                            danger
                            size="small"
                            icon={<Stop size={13} weight="fill" />}
                            loading={stoppingTrain}
                            onClick={onStopTraining}
                          >
                            停止
                          </Button>
                        </>
                      ) : (
                        <>
                          {job.can_resume && (
                            <Button
                              type="primary"
                              size="small"
                              icon={<Play size={13} weight="fill" />}
                              loading={resumingTrain}
                              disabled={isAnyBusy}
                              onClick={() => onResumeJob(job)}
                            >
                              恢复训练
                            </Button>
                          )}
                          {job.has_model && (
                            <Button
                              type={job.can_resume ? 'default' : 'primary'}
                              ghost={!job.can_resume}
                              size="small"
                              icon={<ChartBar size={14} weight="bold" />}
                              onClick={() => onEvalJob(job)}
                            >
                              去评测
                            </Button>
                          )}
                          {job.has_model && (
                            <Button
                              size="small"
                              icon={<Cube size={14} />}
                              onClick={() => onInspectModel(job.model_id)}
                            >
                              查看模型
                            </Button>
                          )}
                          <Button
                            size="small"
                            icon={<Copy size={13} />}
                            onClick={() => onReuseParams(job)}
                          >
                            复用参数新建
                          </Button>
                          {job.has_logs && (
                            <Button
                              size="small"
                              icon={<TerminalWindow size={13} />}
                              onClick={() => onViewLogs(job)}
                            >
                              查看日志
                            </Button>
                          )}
                        </>
                      )}
                      {!isRunning && (
                        <JobRecordActions kind="training" id={job.run_id} name={job.display_name} onChange={onRefresh} />
                      )}
                    </Space>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {pagination}
      </div>
    </div>
  );
};

export interface EvaluationJobsListViewProps {
  jobs: EvaluationJobSummary[];
  loading: boolean;
  stoppingEval: boolean;
  availableModelIds: Set<string>;
  onRefresh: () => void;
  onNewEvaluation: () => void;
  onOpenLiveEval: () => void;
  onStopEval: () => void;
  onOpenReport: (job: EvaluationJobSummary) => void;
  onRerunEval: (job: EvaluationJobSummary) => void;
  onInspectModel: (modelId: string) => void;
}

export const EvaluationJobsListView: React.FC<EvaluationJobsListViewProps> = ({
  jobs,
  loading,
  stoppingEval,
  availableModelIds,
  onRefresh,
  onNewEvaluation,
  onOpenLiveEval,
  onStopEval,
  onOpenReport,
  onRerunEval,
  onInspectModel,
}) => {
  const [filter, setFilter] = useState<'all' | 'running' | 'improved' | 'other'>('all');

  const counts = useMemo(() => {
    let running = 0;
    let improved = 0;
    let other = 0;
    for (const j of jobs) {
      if (j.status === 'running') running += 1;
      else if (j.status === 'completed' && j.verdict === 'improved') improved += 1;
      else other += 1;
    }
    return { total: jobs.length, running, improved, other };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    if (filter === 'all') return jobs;
    if (filter === 'running') return jobs.filter((j) => j.status === 'running');
    if (filter === 'improved') return jobs.filter((j) => j.status === 'completed' && j.verdict === 'improved');
    return jobs.filter((j) => j.status !== 'running' && !(j.status === 'completed' && j.verdict === 'improved'));
  }, [jobs, filter]);
  const { rows: pageJobs, pagination, resetPage } = useListPagination(filteredJobs);

  return (
    <div className="hs-bezel">
      <div className="hs-bezel-inner">
        <div className="hs-task-list-header">
          <div>
            <div className="hs-eyebrow">
              <ChartBar size={15} weight="bold" style={{ color: 'var(--hs-accent)' }} />
              <span>评测任务列表 ({counts.total})</span>
              {counts.running > 0 && (
                <Tag bordered={false} color="processing" style={{ margin: 0, borderRadius: 999 }}>
                  评测中 {counts.running}
                </Tag>
              )}
            </div>
            <Text type="secondary" style={{ fontSize: 12.5, display: 'block', marginTop: 4 }}>
              展示所有同种子先后手配对评测任务的状态、关键参数与胜率结论，点击可进入完整报告页、复测或查看对应模型
            </Text>
          </div>

          <Space size={10} wrap>
            <Segmented
              size="small"
              value={filter}
              onChange={(v) => {
                setFilter(v as typeof filter);
                resetPage();
              }}
              options={[
                { value: 'all', label: `全部 (${counts.total})` },
                { value: 'running', label: `评测中 (${counts.running})` },
                { value: 'improved', label: `胜率提升 (${counts.improved})` },
                { value: 'other', label: `其他 (${counts.other})` },
              ]}
            />
            <Button
              size="middle"
              icon={<ArrowsClockwise size={14} />}
              loading={loading}
              onClick={onRefresh}
            >
              刷新
            </Button>
            <Button
              type="primary"
              size="middle"
              icon={<Plus size={15} weight="bold" />}
              onClick={onNewEvaluation}
              style={{ fontWeight: 600, borderRadius: 9 }}
            >
              新建评测任务
            </Button>
          </Space>
        </div>

        {filteredJobs.length === 0 ? (
          <div style={{ padding: '48px 16px' }}>
            <Empty
              description={
                <span style={{ color: 'var(--hs-text-muted)', fontSize: 13 }}>
                  {jobs.length === 0
                    ? '暂无评测任务记录，点击下方按钮选择基线与候选模型发起配对评测'
                    : '当前筛选条件下没有匹配的评测任务'}
                </span>
              }
            >
              {jobs.length === 0 && (
                <Button
                  type="primary"
                  icon={<Plus size={15} weight="bold" />}
                  onClick={onNewEvaluation}
                  style={{ fontWeight: 600, borderRadius: 9 }}
                >
                  新建评测任务
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <div className="hs-task-card-list">
            {pageJobs.map((job) => {
              const isRunning = job.status === 'running';
              const delta = job.delta_pp;
              const canOpenModel = Boolean(job.after_model_id && availableModelIds.has(job.after_model_id));
              const modelPair = `${job.before_model_name || job.before_model_id} → ${job.after_model_name || job.after_model_id}`;

              return (
                <div
                  key={job.eval_id}
                  className={`hs-task-card ${isRunning ? 'is-running' : ''}`}
                >
                  <div className="hs-task-card-top">
                    <Space size={8} wrap align="center">
                      {job.display_name ? (
                        <>
                          <Text strong style={{ fontSize: 14.5 }}>{job.display_name}</Text>
                          <Text type="secondary">{modelPair}</Text>
                        </>
                      ) : (
                        <>
                          <Text strong style={{ fontSize: 14.5 }}>
                            {job.before_model_name || job.before_model_id}
                          </Text>
                          <ArrowRight size={14} style={{ color: 'var(--hs-text-muted)' }} />
                          <Text strong style={{ fontSize: 14.5, color: 'var(--hs-accent)' }}>
                            {job.after_model_name || job.after_model_id}
                          </Text>
                        </>
                      )}
                      <Tag
                        bordered={false}
                        color={evalStatusColor(job)}
                        style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}
                      >
                        {evalBadgeText(job)}
                      </Tag>
                      <Tag bordered={false} style={{ margin: 0, borderRadius: 999 }}>
                        {job.scope_label} · {job.device.toUpperCase()}
                      </Tag>
                    </Space>

                    <Space size={12} style={{ fontSize: 12, color: 'var(--hs-text-muted)' }}>
                      <span>{formatTimestamp(job.created_at)}</span>
                      {job.elapsed_sec > 0 && <span>耗时 {formatDurationCompact(job.elapsed_sec)}</span>}
                    </Space>
                  </div>

                  {isRunning && (
                    <div className="hs-task-progress-row">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          fontSize: 12.5,
                          marginBottom: 4,
                        }}
                      >
                        <Text type="secondary">{job.stage_text || '正在执行同种子配对模拟对局…'}</Text>
                        <Text strong style={{ fontFamily: 'var(--hs-font-mono)', fontSize: 12 }}>
                          {job.games_done} / {job.games_total} 局 · {job.percent}%
                        </Text>
                      </div>
                      <Progress percent={job.percent} size="small" showInfo={false} status="active" />
                    </div>
                  )}

                  {job.has_report && job.before_winrate !== null && job.after_winrate !== null && delta !== null && (
                    <div className="hs-eval-summary-strip">
                      <div className="hs-eval-summary-kpi">
                        <span className="hs-task-param-label">训练前胜率</span>
                        <Text strong style={{ fontSize: 15, fontFamily: 'var(--hs-font-mono)' }}>
                          {job.before_winrate.toFixed(1)}%
                          <Text type="secondary" style={{ fontSize: 11.5, marginLeft: 5, fontWeight: 400 }}>
                            ({job.before_wins}/{job.valid_games})
                          </Text>
                        </Text>
                      </div>
                      <div className="hs-eval-summary-kpi">
                        <span className="hs-task-param-label">训练后胜率</span>
                        <Text
                          strong
                          style={{
                            fontSize: 15,
                            fontFamily: 'var(--hs-font-mono)',
                            color: delta > 0 ? 'var(--hs-emerald)' : 'var(--hs-text-primary)',
                          }}
                        >
                          {job.after_winrate.toFixed(1)}%
                          <Text type="secondary" style={{ fontSize: 11.5, marginLeft: 5, fontWeight: 400 }}>
                            ({job.after_wins}/{job.valid_games})
                          </Text>
                        </Text>
                      </div>
                      <div className="hs-eval-summary-kpi">
                        <span className="hs-task-param-label">胜率净变化</span>
                        <Text
                          strong
                          style={{
                            fontSize: 15,
                            fontFamily: 'var(--hs-font-mono)',
                            color:
                              delta > 0
                                ? 'var(--hs-emerald)'
                                : delta < 0
                                  ? '#ef4444'
                                  : 'var(--hs-text-primary)',
                          }}
                        >
                          {delta >= 0 ? '+' : ''}
                          {delta.toFixed(1)} pp
                        </Text>
                      </div>
                      <div className="hs-eval-summary-kpi">
                        <span className="hs-task-param-label">先后手与检验</span>
                        <Text style={{ fontSize: 12, fontFamily: 'var(--hs-font-mono)' }}>
                          {job.mcnemar_p !== null ? `p=${job.mcnemar_p.toFixed(3)}` : ''}
                          {job.first_player
                            ? ` · 先${job.first_player.before_winrate.toFixed(0)}%→${job.first_player.after_winrate.toFixed(0)}%`
                            : ''}
                          {job.second_player
                            ? ` · 后${job.second_player.before_winrate.toFixed(0)}%→${job.second_player.after_winrate.toFixed(0)}%`
                            : ''}
                        </Text>
                      </div>
                    </div>
                  )}

                  <div className="hs-task-params-grid">
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">评测规模</span>
                      <Text strong style={{ fontSize: 13, fontFamily: 'var(--hs-font-mono)' }}>
                        每模型 {job.games_per_model} 局
                        {job.valid_games > 0 ? `（有效 ${job.valid_games} 局）` : ''}
                      </Text>
                    </div>
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">主练卡组</span>
                      <Text strong ellipsis={{ tooltip: job.primary_deck_label }} style={{ fontSize: 13 }}>
                        {job.primary_deck_label}
                      </Text>
                    </div>
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">对手范围</span>
                      <Text strong ellipsis={{ tooltip: job.opponent_label }} style={{ fontSize: 13 }}>
                        {job.opponent_label}
                      </Text>
                    </div>
                    <div className="hs-task-param-cell">
                      <span className="hs-task-param-label">种子与决策速度</span>
                      <Text strong style={{ fontSize: 13, fontFamily: 'var(--hs-font-mono)' }}>
                        {job.first_seed ? `Seed ${job.first_seed}` : '默认种子'}
                        {job.avg_decision_ms ? ` · ${job.avg_decision_ms.toFixed(1)} ms` : ''}
                      </Text>
                    </div>
                  </div>

                  <div className="hs-task-card-footer">
                    <Space size={10} wrap style={{ fontSize: 12, color: 'var(--hs-text-muted)' }}>
                      <span style={{ fontFamily: 'var(--hs-font-mono)' }}>{job.eval_id}</span>
                      {job.has_report && (
                        <span>
                          反败为胜 +{job.flipped_l_to_w} · 由胜转负 -{job.flipped_w_to_l}
                        </span>
                      )}
                      {job.error && (
                        <Text type="danger" style={{ fontSize: 12 }}>
                          错误：{job.error}
                        </Text>
                      )}
                    </Space>

                    <Space size={8} wrap>
                      {isRunning ? (
                        <>
                          <Button
                            type="primary"
                            size="small"
                            icon={<Eye size={14} weight="bold" />}
                            onClick={onOpenLiveEval}
                          >
                            查看实时进度
                          </Button>
                          <Button
                            danger
                            size="small"
                            icon={<Stop size={13} weight="fill" />}
                            loading={stoppingEval}
                            onClick={onStopEval}
                          >
                            停止评测
                          </Button>
                        </>
                      ) : (
                        <>
                          {job.has_report && (
                            <Button
                              type="primary"
                              size="small"
                              icon={<Eye size={14} weight="bold" />}
                              onClick={() => onOpenReport(job)}
                            >
                              查看完整报告
                            </Button>
                          )}
                          <Button
                            size="small"
                            icon={<Copy size={13} />}
                            onClick={() => onRerunEval(job)}
                          >
                            复测 / 调参
                          </Button>
                          {canOpenModel && (
                            <Button
                              size="small"
                              icon={<Cube size={14} />}
                              onClick={() => onInspectModel(job.after_model_id)}
                            >
                              查看模型
                            </Button>
                          )}
                          <JobRecordActions kind="evaluation" id={job.eval_id} name={job.display_name || modelPair} onChange={onRefresh} />
                        </>
                      )}
                    </Space>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {pagination}
      </div>
    </div>
  );
};
