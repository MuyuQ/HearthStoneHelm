import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, ConfigProvider, theme } from 'antd';
import {
  Check, CircleNotch, FileText, Sparkle, Stop, TerminalWindow, Warning,
} from '@phosphor-icons/react';
import { api } from '../api';
import type { Operation, OverlayData } from '../matchView';
import './matchOverlay.css';

function Result({ value }: { value: Operation['result'] }) {
  const active = value === '执行中' || value === '待确认';
  const Icon = active ? CircleNotch : value === '成功' ? Check : Warning;
  return (
    <span className="hud-result" data-result={value}>
      <Icon size={14} weight={active || value === '成功' ? 'bold' : 'fill'} />
      {value}
    </span>
  );
}

function MatchPanel({ data }: { data: OverlayData }) {
  const panel = useRef<HTMLElement>(null);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState('');
  const { dark, automatic, phase, turn, deck, plan, operations, events } = data;
  const [first, ...next] = plan.steps;
  const rawAdvice = first || plan.mulliganSummary || (phase === '对手回合' ? '等待对手操作' : '等待推荐…');
  // Respect explicit newlines; also split structured "保留 [...] ｜ 替换 [...]" lines cleanly.
  const adviceLines = rawAdvice
    .split(/\r?\n/)
    .flatMap((part) => (part.includes('｜') || part.includes(' | ') ? part.split(/\s*[｜|]\s*/) : [part]))
    .map((line) => line.trim())
    .filter(Boolean);
  const isLongAdvice = rawAdvice.length > 14 || adviceLines.length > 1;

  useLayoutEffect(() => {
    const element = panel.current!;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const measure = () => {
      const rect = element.querySelector('button')?.getBoundingClientRect();
      window.hsDesktop?.overlayLayout?.(element.offsetHeight, rect?.toJSON() ?? null);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [dark, automatic, stopping, error]);

  async function stop() {
    if (stopping) return;
    setStopping(true);
    setError('');
    try {
      const result = await api.stop('now');
      if (!result.ok) throw new Error(result.error || '停止失败，请重试');
    } catch (err) {
      setError(err instanceof Error ? err.message : '停止失败，请重试');
      setStopping(false);
    }
  }

  return (
    <ConfigProvider theme={{ algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
      <aside className="match-hud" ref={panel}>
        <header>
          <img src="./logo.png" width="24" height="24" alt="" />
          <strong>炉石星舵</strong>
          <span className="hud-live">{automatic ? '自动挂机中' : '只读推荐'}</span>
          {automatic && (
            <Button danger size="small" loading={stopping} icon={<Stop size={12} weight="fill" />}
              onClick={stop}>
              {stopping ? '停止中' : '停止挂机'}
            </Button>
          )}
        </header>
        {error && <div role="alert">{error}</div>}
        <div className="hud-meta">
          <span>{deck}</span>{turn ? <span>·　T{turn}</span> : null}
          <span>{phase}</span>
        </div>
        <section>
          <h2>
            <Sparkle weight="fill" size={16} />当前推荐
            <small>预估胜率 <b>{plan.winProb == null ? '—' : plan.winProb.toFixed(1) + '%'}</b></small>
          </h2>
          <div className="hud-advice">
            <strong className={isLongAdvice ? 'long' : ''}>
              {adviceLines.join('\n')}
            </strong>
            {next.length > 0 && <div className="hud-next"><span>接着</span>{next.slice(0, 3).join(' → ')}</div>}
          </div>
        </section>
        {automatic && (
          <section>
            <h2><TerminalWindow size={16} />操作日志</h2>
            {operations.map(({ time, action, result }, index) => (
              <div key={index} className="hud-row" data-active={result === '执行中'}>
                <time>{time}</time><span>{action}</span><Result value={result} />
              </div>
            ))}
            {!operations.length && <div className="hud-empty">等待本局首次操作</div>}
          </section>
        )}
        <section>
          <h2><FileText size={16} />对局日志</h2>
          {events.map(({ time, text }, index) => (
            <div key={index} className="hud-row"><time>{time}</time><span>{text}</span></div>
          ))}
          {!events.length && <div className="hud-empty">等待对局事件</div>}
        </section>
      </aside>
    </ConfigProvider>
  );
}

export function MatchOverlay() {
  const [data, setData] = useState<OverlayData | null>(null);
  useEffect(() => window.hsDesktop?.onOverlay?.(setData), []);
  return data ? <MatchPanel key={data.id} data={data} /> : null;
}
