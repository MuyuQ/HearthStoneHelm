import React from 'react';
import { Alert, App as AntApp, Button, Col, Row, Space, Tag, Typography } from 'antd';
import {
  ArrowSquareOut,
  ChatCircleDots,
  Copy,
  GithubLogo,
  Heart,
  ShieldWarning,
  Sparkle,
  Star,
  UsersThree,
} from '@phosphor-icons/react';
import qqGroupQr from '../assets/hslegend_qq_group.jpg';

const { Paragraph, Text, Title } = Typography;

export const GITHUB_REPO_URL = 'https://github.com/xingbofeng/HearthStoneHelm';
export const GITHUB_ISSUES_URL = 'https://github.com/xingbofeng/HearthStoneHelm/issues';
export const HSLEGEND_ARRIVER_URL = 'https://gitee.com/donaldyip/hslegend-arriver';
export const QQ_GROUP_NUMBER = '1108368659';

const UPSTREAM_REFS = [
  {
    name: 'HearthPilot',
    url: 'https://github.com/AmazingAmbudance/HearthPilot',
    desc: '核心策略与神经搜索推理层（.NET 10 FasterStone 离线模拟器与 AutoStoneNet 模型）',
  },
  {
    name: 'HSLegendArriver（Arriver 原版）',
    url: HSLEGEND_ARRIVER_URL,
    desc: '操作层直接上游基线，提供对局状态机、盒子 DOM/OCR 驱动与常驻守护',
  },
  {
    name: 'HSArriver-Moyu',
    url: 'https://github.com/tomoe1-1/HSArriver-Moyu',
    desc: '日志后置条件确认、特殊机制热修、真人化轨迹与认输风控参考',
  },
  {
    name: 'AutoHS / FasterStone / HearthSim',
    url: 'https://github.com/KeyStarr/SoloStone',
    desc: '跨平台底层适配与高速离线规则仿真基石',
  },
];

export const AboutPanel: React.FC = () => {
  const { message } = AntApp.useApp();

  const openUrl = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyGroup = async () => {
    try {
      await navigator.clipboard.writeText(QQ_GROUP_NUMBER);
      message.success(`已复制 QQ 群号：${QQ_GROUP_NUMBER}`);
    } catch {
      message.info(`QQ 群号：${QQ_GROUP_NUMBER}`);
    }
  };

  return (
    <div style={{ maxWidth: 1080, margin: '4px auto 32px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Hero: GitHub Star CTA */}
      <div className="hs-bezel">
        <div className="hs-bezel-inner" style={{ padding: '24px 28px' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 20,
            }}
          >
            <div style={{ flex: '1 1 460px', minWidth: 280 }}>
              <div style={{ marginBottom: 8 }}>
                <div className="hs-eyebrow">
                  <Sparkle size={14} weight="fill" />
                  <span>开源免费 · 持续演进</span>
                </div>
              </div>
              <Space size={10} wrap align="center">
                <Title level={3} style={{ margin: 0, letterSpacing: '-0.02em' }}>
                  炉石星舵 · HearthStoneHelm
                </Title>
                <Tag bordered={false} color="processing" style={{ margin: 0, fontWeight: 600 }}>
                  AGPL-3.0 开源
                </Tag>
                <Tag bordered={false} color="success" style={{ margin: 0, fontWeight: 600 }}>
                  Windows &amp; macOS 双端支持
                </Tag>
              </Space>
              <Paragraph
                type="secondary"
                style={{ marginTop: 10, marginBottom: 0, fontSize: 13.5, lineHeight: 1.75 }}
              >
                如果「炉石星舵」对你的炉石 AI 研究、本地自博弈训练或跨平台自动化体验有帮助，欢迎前往
                GitHub 仓库点亮一颗免费的 <Text strong>⭐ Star</Text>！你的每一个 Star
                都是项目持续适配新补丁、优化策略与完善体验的最大动力。
              </Paragraph>
            </div>

            <Space direction="vertical" size={10} style={{ minWidth: 220 }}>
              <Button
                type="primary"
                size="large"
                block
                icon={<Star size={17} weight="fill" style={{ color: '#fde047' }} />}
                onClick={() => openUrl(GITHUB_REPO_URL)}
                style={{
                  height: 44,
                  borderRadius: 11,
                  fontWeight: 700,
                  boxShadow: '0 6px 18px rgba(37, 99, 235, 0.28)',
                }}
              >
                前往 GitHub 点亮 Star
              </Button>
              <Button
                size="middle"
                block
                icon={<GithubLogo size={16} weight="bold" />}
                onClick={() => openUrl(GITHUB_ISSUES_URL)}
                style={{ borderRadius: 10, fontWeight: 600 }}
              >
                反馈问题 / 功能建议 (Issues)
              </Button>
            </Space>
          </div>
        </div>
      </div>

      {/* Community QQ Group + Upstream Acknowledgements */}
      <Row gutter={[18, 18]}>
        <Col xs={24} lg={13}>
          <div className="hs-bezel" style={{ height: '100%' }}>
            <div className="hs-bezel-inner" style={{ padding: '22px 24px', height: '100%' }}>
              <Space size={8} align="center" style={{ marginBottom: 14 }}>
                <UsersThree size={19} weight="duotone" style={{ color: 'var(--hs-accent)' }} />
                <Title level={5} style={{ margin: 0 }}>
                  HSLegendArriver 开源技术交流群
                </Title>
                <Tag bordered={false} color="blue" style={{ margin: 0 }}>
                  QQ 群 {QQ_GROUP_NUMBER}
                </Tag>
              </Space>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 20,
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    background: '#ffffff',
                    padding: 10,
                    borderRadius: 14,
                    border: '1px solid rgba(15, 23, 42, 0.12)',
                    boxShadow: '0 6px 18px rgba(15, 23, 42, 0.08)',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={qqGroupQr}
                    alt={`HSLegend交流群 QQ群 ${QQ_GROUP_NUMBER}`}
                    style={{
                      width: 176,
                      height: 'auto',
                      display: 'block',
                      borderRadius: 8,
                    }}
                  />
                </div>

                <div style={{ flex: '1 1 220px', minWidth: 200 }}>
                  <Paragraph style={{ fontSize: 13, lineHeight: 1.75, marginBottom: 10 }}>
                    <Text strong>归属说明：</Text>
                    该群是上游项目{' '}
                    <a
                      href={HSLEGEND_ARRIVER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      HSLegendArriver（Gitee）
                    </a>{' '}
                    的社区交流群，<Text strong>并非本项目作者个人建立的群</Text>。
                  </Paragraph>
                  <Paragraph
                    type="secondary"
                    style={{ fontSize: 12.8, lineHeight: 1.75, marginBottom: 14 }}
                  >
                    群内聚集了许多对炉石 AI、离线模拟、神经搜索与工程自动化感兴趣的大佬和开源爱好者，本项目仅是在各位前辈成果基础上的一次抛砖引玉，欢迎大家扫码或搜索群号进群共同交流探讨。
                  </Paragraph>
                  <Space size={8} wrap>
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      icon={<Copy size={14} />}
                      onClick={() => void handleCopyGroup()}
                      style={{ borderRadius: 8, fontWeight: 600 }}
                    >
                      复制群号 {QQ_GROUP_NUMBER}
                    </Button>
                    <Button
                      size="small"
                      icon={<ChatCircleDots size={14} />}
                      onClick={() => openUrl(HSLEGEND_ARRIVER_URL)}
                      style={{ borderRadius: 8 }}
                    >
                      访问 HSLegendArriver
                    </Button>
                  </Space>
                </div>
              </div>
            </div>
          </div>
        </Col>

        <Col xs={24} lg={11}>
          <div className="hs-bezel" style={{ height: '100%' }}>
            <div className="hs-bezel-inner" style={{ padding: '22px 24px', height: '100%' }}>
              <Space size={8} align="center" style={{ marginBottom: 14 }}>
                <Heart size={18} weight="duotone" style={{ color: '#ef4444' }} />
                <Title level={5} style={{ margin: 0 }}>
                  致谢与上游参考项目
                </Title>
              </Space>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {UPSTREAM_REFS.map((item) => (
                  <div
                    key={item.name}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: 'var(--hs-card-bg)',
                      border: '1px solid var(--hs-shell-ring)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        marginBottom: 4,
                      }}
                    >
                      <Text strong style={{ fontSize: 13 }}>
                        {item.name}
                      </Text>
                      <Button
                        type="link"
                        size="small"
                        icon={<ArrowSquareOut size={13} />}
                        onClick={() => openUrl(item.url)}
                        style={{ padding: 0, height: 'auto', fontSize: 12 }}
                      >
                        仓库
                      </Button>
                    </div>
                    <Text type="secondary" style={{ fontSize: 12, lineHeight: 1.55 }}>
                      {item.desc}
                    </Text>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Col>
      </Row>

      {/* Disclaimer */}
      <div className="hs-bezel">
        <div className="hs-bezel-inner" style={{ padding: '20px 24px' }}>
          <Space size={8} align="center" style={{ marginBottom: 12 }}>
            <ShieldWarning size={19} weight="fill" style={{ color: '#f59e0b' }} />
            <Title level={5} style={{ margin: 0 }}>
              免责声明
            </Title>
          </Space>

          <Alert
            type="warning"
            showIcon={false}
            style={{ borderRadius: 12, padding: '14px 16px' }}
            description={
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.75 }}>
                <div>
                  <Text strong>1. 技术研究与合规使用：</Text>
                  本项目与上述交流群均仅限离线博弈模拟、AI 搜索决策架构研究与跨平台编程学习交流使用，严禁用于任何商业牟利或违反游戏规则与平台服务条款的用途。
                </div>
                <div>
                  <Text strong>2. 责任归属：</Text>
                  使用本项目开源代码、模型权重或参与交流群讨论所产生的一切行为与后果，均由使用者及参与者自行承担，与该交流群群主/管理员、各上游开源作者及本项目维护者无关。
                </div>
                <div>
                  <Text strong>3. 商标与版权声明：</Text>
                  <Text italic>Hearthstone</Text>（《炉石传说》）与 <Text italic>Blizzard</Text>
                  （暴雪）相关名称、图标及商标均归 Blizzard Entertainment, Inc.
                  或其各自权利人所有；本项目独立于 Blizzard Entertainment，未获其背书或授权。本项目整体依据
                  AGPL-3.0 协议开源发布。
                </div>
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
};
