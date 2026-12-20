import { Progress, Space, Spin, Typography } from 'antd';
import type { TrainingCudaUpgradeStatus } from '../types';

const { Text } = Typography;

const phaseLabels = {
  preparing: '正在检测显卡和驱动',
  downloading: '正在下载 CUDA 组件',
  installing: '正在安装 CUDA 组件',
  verifying: '正在验证 GPU 加速',
};

function formatBytes(bytes: number): string {
  const mib = bytes / 1024 ** 2;
  return mib >= 1024 ? `${(mib / 1024).toFixed(2)} GiB` : `${mib.toFixed(1)} MiB`;
}

export function CudaInstallProgress({ status }: { status: TrainingCudaUpgradeStatus }) {
  const progress = status.progress;
  const phase = progress?.phase ?? 'preparing';
  const downloaded = progress?.downloaded_bytes;
  const total = progress?.total_bytes;
  const percent = downloaded != null && total && total > 0
    ? Math.min(100, Math.floor(downloaded / total * 100))
    : undefined;

  return (
    <div className="hs-cuda-progress">
      <div className="hs-cuda-progress-copy">
        <Space size={8}>
          {percent == null && <Spin size="small" />}
          <Text strong role="status">{phaseLabels[phase]}</Text>
        </Space>
        {downloaded != null && (
          <Text type="secondary">
            {formatBytes(downloaded)}{total ? ` / ${formatBytes(total)}` : ' 已下载'}
          </Text>
        )}
      </div>
      {percent != null && (
        <Progress percent={percent} status="active" size="small" aria-label="CUDA 下载进度" />
      )}
    </div>
  );
}
