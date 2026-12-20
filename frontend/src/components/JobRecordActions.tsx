import { useState } from 'react';
import { App as AntdApp, Button, Input, Modal, Popconfirm, Space } from 'antd';
import { PencilSimple, Trash } from '@phosphor-icons/react';
import { api } from '../api';

interface JobRecordActionsProps {
  kind: 'training' | 'evaluation';
  id: string;
  name: string;
  onChange: () => void;
}

export function JobRecordActions({ kind, id, name, onChange }: JobRecordActionsProps) {
  const { message } = AntdApp.useApp();
  const [draft, setDraft] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = kind === 'training' ? '训练任务' : '评测任务';
  const preserved = kind === 'training' ? '模型、训练断点和日志会保留。' : '评测报告和关联模型会保留。';

  const save = async (newName?: string) => {
    setBusy(true);
    try {
      const result = newName === undefined
        ? await api.deleteJob(kind, id)
        : await api.renameJob(kind, id, newName);
      if (!result.ok) {
        message.error(result.error || '任务记录更新失败');
        return;
      }
      setRenaming(false);
      message.success(newName === undefined ? '已删除列表记录' : '已重命名任务');
      onChange();
    } catch (error) {
      message.error(error instanceof Error ? error.message : '任务记录更新失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Space size={8} wrap>
      <Button
        size="small"
        icon={<PencilSimple size={14} />}
        aria-label={`重命名${label} ${name}`}
        disabled={busy}
        onClick={() => {
          setDraft(name.slice(0, 64));
          setRenaming(true);
        }}
      >
        重命名
      </Button>
      <Popconfirm
        title={`删除「${name}」的列表记录？`}
        description={preserved}
        okText="删除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
        onConfirm={() => save()}
      >
        <Button size="small" danger disabled={busy} icon={<Trash size={14} />} aria-label={`删除${label} ${name}`}>
          删除
        </Button>
      </Popconfirm>
      <Modal
        open={renaming}
        title={`重命名${label}`}
        okText="保存"
        cancelText="取消"
        okButtonProps={{ disabled: !draft.trim() }}
        confirmLoading={busy}
        onCancel={() => !busy && setRenaming(false)}
        onOk={() => void save(draft.trim())}
      >
        <Input
          aria-label={`${label}名称`}
          maxLength={64}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onPressEnter={() => {
            if (draft.trim() && !busy) void save(draft.trim());
          }}
        />
      </Modal>
    </Space>
  );
}
