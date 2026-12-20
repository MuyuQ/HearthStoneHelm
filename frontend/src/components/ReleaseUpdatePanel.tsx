import { useEffect, useState } from 'react';
import { Button, Space, Tooltip, Typography } from 'antd';
import { ArrowsClockwise, ArrowSquareOut } from '@phosphor-icons/react';
import { detectHostPlatform } from '../api';
import { getLatestStableRelease, LATEST_RELEASE_PAGE, type StableRelease } from '../releaseUpdates';

declare const __HS_DESKTOP_VERSION__: string;

const currentVersion = __HS_DESKTOP_VERSION__;
const { Text, Title } = Typography;

export function ReleaseUpdatePanel() {
  const [checkCount, setCheckCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [release, setRelease] = useState<StableRelease | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    void getLatestStableRelease(currentVersion, detectHostPlatform(), controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setRelease(result);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setRelease(null);
        setError(reason instanceof Error ? reason.message : '检查更新失败。');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [checkCount]);

  const updateAvailable = release?.status === 'available';
  return (
    <section className="hs-bezel" aria-labelledby="about-update-title">
      <div className="hs-bezel-inner hs-about-update">
        <div>
          <Title id="about-update-title" level={5} style={{ margin: '0 0 4px' }}>软件更新</Title>
          <Space size={[8, 4]} wrap>
            <Text>当前版本 v{currentVersion.replace(/^v/i, '')}</Text>
            <span role="status">
              {loading ? <Text type="secondary">正在检查稳定版…</Text>
                : error ? <Text type="warning">{error}</Text>
                  : updateAvailable ? <Text strong>稳定版 v{release.version} 已发布</Text>
                    : release?.status === 'ahead' ? <Text type="secondary">当前版本高于稳定版 v{release.version}</Text>
                      : <Text type="success">已是最新稳定版</Text>}
            </span>
          </Space>
        </div>
        <Space size={8} wrap>
          <Button
            icon={<ArrowsClockwise size={15} />}
            loading={loading}
            onClick={() => setCheckCount((count) => count + 1)}
          >
            检查更新
          </Button>
          {!loading && (updateAvailable || error) && (
            <Tooltip
              title={
                updateAvailable
                  ? `发现新正式版 v${release?.version}，点击打开 GitHub Release 页面下载更新`
                  : '前往 GitHub Release 页面查看最新发布版本'
              }
            >
              <Button
                type={updateAvailable ? 'primary' : 'default'}
                icon={<ArrowSquareOut size={15} />}
                href={release?.releaseUrl || LATEST_RELEASE_PAGE}
                target="_blank"
                rel="noopener noreferrer"
              >
                {updateAvailable ? `前往更新 (v${release?.version})` : '查看发布页'}
              </Button>
            </Tooltip>
          )}
        </Space>
      </div>
    </section>
  );
}
