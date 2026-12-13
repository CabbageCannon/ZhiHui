import {
  CalendarDays,
  Check,
  Download,
  FileCheck2,
  FileText,
  MapPin,
  Megaphone,
  Mic2,
  Network,
  Users,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useState } from "react";
import { api, json, useAction } from "./api";
import { useApp } from "./context";
import type { Content, Settings, User } from "./types";
import { Area, Empty, Feedback, Field, Loading, PageHeading } from "./ui";

function ResearchGraphic() {
  return (
    <div className="research-graphic" aria-hidden="true">
      <svg viewBox="0 0 540 450" className="network-art">
        <defs>
          <pattern
            id="grid"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r="1" fill="#cbd5e1" />
          </pattern>
        </defs>
        <rect x="10" y="10" width="520" height="430" fill="url(#grid)" />
        <circle cx="270" cy="225" r="174" fill="none" stroke="#cbd5e1" />
        <circle
          cx="270"
          cy="225"
          r="125"
          fill="none"
          stroke="#cbd5e1"
          strokeDasharray="4 7"
        />
        <path
          d="M105 195L222 88L415 146L430 314L270 393L110 320Z M222 88L270 225L105 195 M415 146L270 225L430 314 M270 393L270 225L110 320"
          fill="none"
          stroke="#8baea7"
          strokeWidth="1.5"
        />
        {[
          [105, 195],
          [222, 88],
          [415, 146],
          [430, 314],
          [270, 393],
          [110, 320],
        ].map(([cx, cy], i) => (
          <g key={i}>
            <circle
              cx={cx}
              cy={cy}
              r="10"
              fill="#f8fafc"
              stroke="#0f766e"
              strokeWidth="2"
            />
            <circle cx={cx} cy={cy} r="3" fill="#0f766e" />
          </g>
        ))}
      </svg>
      <div className="art-paper">
        <span className="art-paper-top">
          <FileText size={20} />
          RESEARCH PAPER
          <span className="art-dot" />
        </span>
        <div className="art-title">
          每一份研究，
          <br />
          都值得被看见。
        </div>
        <div className="art-lines">
          <i />
          <i />
          <i />
        </div>
        <div className="art-tags">
          <span>Data science</span>
          <span>Innovation</span>
        </div>
        <div className="art-paper-bottom">
          <span className="stacked-avatars">
            <b>研</b>
            <b>学</b>
            <b>知</b>
          </span>
          <span>连接思想，共创价值</span>
        </div>
      </div>
      <span className="art-label art-label-one">
        <Network size={17} /> 跨学科探索
      </span>
      <span className="art-label art-label-two">
        <FileCheck2 size={17} /> 同行评审
      </span>
      <span className="art-bottom">IDEAS CONNECT. KNOWLEDGE GROWS.</span>
    </div>
  );
}
function Dates({
  settings,
  compact = false,
}: {
  settings: Settings;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "dates-grid" : "dates-list"}>
      {[
        ["投稿截止", settings.submission_deadline],
        ["录用通知", settings.notification_date],
        ["定稿截止", settings.final_deadline],
        ["会议召开", settings.start_date],
      ].map(([label, date], i) => (
        <div className="date-item" key={label}>
          <span className="date-label">
            <span className={i === 0 ? "date-dot active" : "date-dot"} />
            {label}
          </span>
          <strong>{date.replaceAll("-", ".")}</strong>
          {!compact && (
            <small>
              {i === 3
                ? `至 ${settings.end_date}`
                : [
                    "请在此日期前提交送审稿",
                    "登录系统查看录用结果",
                    "完成修改并提交最终版本",
                  ][i]}
            </small>
          )}
        </div>
      ))}
    </div>
  );
}
function Sponsor({ item }: { item: Content }) {
  return (
    <a
      className="sponsor"
      href={String(item.metadata.url || "https://example.com")}
      target="_blank"
      rel="noreferrer"
    >
      {item.file_id ? (
        <img src={`/api/files/${item.file_id}`} alt={item.title + "标识"} />
      ) : (
        <span className="sponsor-mark">{item.title.slice(0, 2)}</span>
      )}
      <div>
        <strong>{item.title}</strong>
        <small>{item.body}</small>
        <span>{String(item.metadata.role || "")}</span>
      </div>
    </a>
  );
}
function ExpertCard({ expert, role }: { expert: User; role?: string }) {
  return (
    <article className="expert-card">
      {expert.photo_file_id ? (
        <img
          className="expert-photo"
          src={`/api/files/${expert.photo_file_id}`}
          alt={expert.name}
        />
      ) : (
        <div className="expert-portrait">
          {expert.name.slice(-2)}
          <span>DSCI</span>
        </div>
      )}
      <div className="expert-info">
        {role && <span className="eyebrow">{role}</span>}
        <h3>
          {expert.name}
          <span>{expert.title}</span>
        </h3>
        <p className="muted">
          {expert.organization} · {expert.department}
        </p>
        <p>{expert.biography}</p>
        {expert.homepage && (
          <a
            className="text-link"
            href={expert.homepage}
            target="_blank"
            rel="noreferrer"
          >
            个人主页
          </a>
        )}
      </div>
    </article>
  );
}

export function PublicPage() {
  const { conference, user } = useApp();
  const { pathname } = useLocation();
  if (!conference) return <Loading />;
  const { settings: s, contents, experts, talks, topics } = conference;
  const notices = contents.filter((c) => c.kind === "notice");
  const urgent = notices.find((c) => c.metadata.urgent);
  const today = new Date().toLocaleDateString("sv-SE");
  const callStatus =
    today > s.end_date
      ? "会议已结束"
      : today >= s.start_date
        ? "会议进行中"
        : today > s.submission_deadline
          ? "投稿已截止"
          : "学术会议征稿中";
  if (pathname === "/")
    return (
      <>
        <section className="hero container">
          <div className="hero-copy">
            <span className="pill">
              <span className="date-dot active" />
              {s.short_name} · {callStatus}
            </span>
            <h1>
              让思想交汇，
              <br />
              让研究<span>向前。</span>
            </h1>
            <p className="hero-name">{s.name}</p>
            <p className="hero-english">{s.english_name}</p>
            <div className="hero-meta">
              <span>
                <CalendarDays size={18} />
                {s.start_date.replaceAll("-", ".")} —{" "}
                {s.end_date.slice(5).replace("-", ".")}
              </span>
              <span>
                <MapPin size={18} />
                {s.location}
              </span>
            </div>
            <div className="button-row">
              <Link
                className="button primary large"
                to={user ? "/work" : "/login"}
              >
                进入投稿系统
              </Link>
              <Link className="button large" to="/call">
                查看征文详情
              </Link>
            </div>
            <div className="hero-footnote">
              <Check size={15} />
              开放交流
              <span />
              严谨评审
              <span />
              启发创新
            </div>
          </div>
          <ResearchGraphic />
        </section>
        {urgent && (
          <div className="container">
            <Link to="/notices" className="urgent-banner">
              <span>
                <Megaphone size={19} />
                <b>会议快讯</b>
              </span>
              <span>{urgent.title}</span>
              <small>查看通知</small>
            </Link>
          </div>
        )}
        <section className="section container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">IMPORTANT DATES</span>
              <h2>把握每一个重要时刻</h2>
            </div>
            <Link to="/call" className="text-link">
              完整投稿指南
            </Link>
          </div>
          <Dates settings={s} compact />
        </section>
        <section className="about-section">
          <div className="container about-grid">
            <div>
              <span className="eyebrow">ABOUT THE CONFERENCE</span>
              <h2>
                以数据为纽带，
                <br />
                共赴一场思想之约。
              </h2>
              <p>{s.description}</p>
              <Link className="text-link" to="/register-attendee">
                报名参加会议
              </Link>
            </div>
            <div className="about-topics">
              {s.theme
                .split("\n")
                .filter(Boolean)
                .map((topic, i) => (
                  <div key={topic}>
                    <span className="topic-icon">
                      {
                        [
                          <Network size={20} />,
                          <Mic2 size={20} />,
                          <FileText size={20} />,
                          <Users size={20} />,
                        ][i % 4]
                      }
                    </span>
                    <span>{topic}</span>
                  </div>
                ))}
            </div>
          </div>
        </section>
        <section className="section container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">KEYNOTE SPEAKERS</span>
              <h2>与前沿思想对话</h2>
            </div>
            <Link className="text-link" to="/talks">
              全部主题报告
            </Link>
          </div>
          <div className="speaker-grid">
            {talks.slice(0, 3).map((t) => (
              <article className="speaker-summary" key={t.id}>
                <div className="speaker-avatar">{t.expert?.name.slice(-2)}</div>
                <span className="eyebrow">KEYNOTE</span>
                <h3>{t.title}</h3>
                <p>
                  {t.expert?.name} · {t.expert?.title}
                </p>
                <small>{t.expert?.organization}</small>
                <Link to="/talks" className="text-link">
                  了解报告
                </Link>
              </article>
            ))}
          </div>
        </section>
        <section className="section container sponsors-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">ORGANIZERS & PARTNERS</span>
              <h2>汇聚力量，携手同行</h2>
            </div>
            <small className="muted">以下为课程演示机构</small>
          </div>
          <div className="sponsors-grid">
            {contents
              .filter((c) => c.kind === "sponsor")
              .map((c) => (
                <Sponsor key={c.id} item={c} />
              ))}
          </div>
        </section>
      </>
    );
  const headings: Record<string, [string, string, string]> = {
    "/call": [
      "CALL FOR PAPERS",
      "会议征文",
      "分享你的研究成果，与同行共同探索新的可能。",
    ],
    "/committee": [
      "COMMITTEE",
      "专家与学术委员会",
      "以严谨的学术标准，支持开放而有深度的交流。",
    ],
    "/talks": [
      "KEYNOTE TALKS",
      "主题报告",
      "来自不同研究方向的洞见，在这里相互启发。",
    ],
    "/schedule": [
      "PROGRAM & VENUE",
      "会议日程",
      "安排好每一程，专注每一次交流。",
    ],
    "/notices": [
      "ANNOUNCEMENTS",
      "重要通知",
      "及时了解会议筹备、投稿与参会动态。",
    ],
    "/register-attendee": [
      "JOIN THE CONFERENCE",
      "参会报名",
      "欢迎来到广州，与研究者们相聚。",
    ],
  };
  const h = headings[pathname];
  return (
    <div className="container public-content">
      <PageHeading eyebrow={h[0]} title={h[1]} description={h[2]} />
      {pathname === "/call" && (
        <div className="public-two-col">
          <div>
            <section className="panel">
              <h2>征文主题</h2>
              <p>{s.description}</p>
              <ul className="topic-list">
                {s.theme
                  .split("\n")
                  .filter(Boolean)
                  .map((t) => (
                    <li key={t}>
                      <Check size={17} />
                      {t}
                    </li>
                  ))}
              </ul>
            </section>
            <section className="panel">
              <h2>论文写作与提交要求</h2>
              <div className="preserve-text">{s.requirements}</div>
            </section>
            <section className="panel">
              <h2>会议资料下载</h2>
              {contents
                .filter((c) => c.kind === "resource")
                .map((c) => (
                  <div key={c.id} className="file-row">
                    <FileText size={24} />
                    <div className="grow">
                      <strong>{c.title}</strong>
                      <small>{c.body}</small>
                    </div>
                    {c.file_id && (
                      <a
                        className="button compact"
                        href={`/api/files/${c.file_id}?download=true`}
                      >
                        <Download size={16} />
                        下载
                      </a>
                    )}
                  </div>
                ))}
            </section>
          </div>
          <aside>
            <section className="panel">
              <h3>重要日期</h3>
              <Dates settings={s} />
              <Link
                to={user ? "/work" : "/login"}
                className="button primary full"
              >
                开始在线投稿
              </Link>
            </section>
            <section className="panel tinted">
              <h3>需要帮助？</h3>
              <p>请联系会议组委会</p>
              <a href={`mailto:${s.contact_email}`} className="text-link">
                {s.contact_email}
              </a>
            </section>
          </aside>
        </div>
      )}
      {pathname === "/committee" && (
        <div className="expert-grid">
          {contents
            .filter((c) => c.kind === "committee")
            .map((c) => {
              const expert = experts.find(
                (e) => e.id === Number(c.metadata.expert_id),
              );
              return expert ? (
                <ExpertCard
                  key={c.id}
                  expert={expert}
                  role={String(c.metadata.role || "")}
                />
              ) : (
                <article className="panel" key={c.id}>
                  {c.file_id && (
                    <img
                      className="expert-photo"
                      src={`/api/files/${c.file_id}`}
                      alt={c.title}
                    />
                  )}
                  <span className="eyebrow">
                    {String(c.metadata.role || "")}
                  </span>
                  <h3>{c.title}</h3>
                  <p>{c.body}</p>
                  {c.metadata.url && (
                    <a
                      className="text-link"
                      href={String(c.metadata.url)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      个人主页
                    </a>
                  )}
                </article>
              );
            })}
        </div>
      )}
      {pathname === "/talks" && (
        <div className="talks-list">
          {topics.map((topic) => (
            <section key={topic.id}>
              <div className="section-heading">
                <div>
                  <h2>{topic.name}</h2>
                  <p className="muted">{topic.introduction}</p>
                </div>
              </div>
              {talks
                .filter((t) => t.topic_id === topic.id)
                .map((t) => (
                  <article className="talk-card" key={t.id}>
                    <div className="talk-speaker">
                      <span className="avatar">{t.expert?.name.slice(-2)}</span>
                      <h3>{t.expert?.name}</h3>
                      <p>{t.expert?.title}</p>
                      <small>{t.expert?.organization}</small>
                    </div>
                    <div>
                      <span className="eyebrow">INVITED TALK</span>
                      <h2>{t.title}</h2>
                      <p>{t.abstract}</p>
                      <div className="hero-meta">
                        <span>
                          <CalendarDays size={17} />
                          {t.scheduled_at}
                        </span>
                        <span>
                          <MapPin size={17} />
                          {t.location}
                        </span>
                      </div>
                      {t.file_id && (
                        <a
                          className="text-link"
                          href={`/api/files/${t.file_id}?download=true`}
                        >
                          下载报告材料
                        </a>
                      )}
                    </div>
                  </article>
                ))}
            </section>
          ))}
          {!talks.length && <Empty>报告安排将由组委会公布。</Empty>}
        </div>
      )}
      {pathname === "/schedule" && (
        <div className="public-two-col">
          <div className="timeline">
            {contents
              .filter((c) => c.kind === "schedule")
              .map((c) => (
                <article className="timeline-item" key={c.id}>
                  <span className="eyebrow">
                    {String(c.metadata.time || "")}
                  </span>
                  <h3>{c.title}</h3>
                  <p>{c.body}</p>
                  <span className="muted">
                    <MapPin size={16} />
                    {String(c.metadata.location || "")}
                  </span>
                </article>
              ))}
          </div>
          <aside>
            <section className="panel">
              <MapPin className="teal" size={30} />
              <h3>会议地点</h3>
              <p>{s.venue}</p>
              <span className="muted">{s.location}</span>
            </section>
            <section className="panel">
              <h3>住宿与交通</h3>
              <p className="preserve-text">{s.accommodation}</p>
              <Link to="/register-attendee" className="button full">
                填写参会报名
              </Link>
            </section>
          </aside>
        </div>
      )}
      {pathname === "/notices" && (
        <div className="notices-list">
          {notices.map((c) => (
            <details className="notice-card" key={c.id}>
              <summary>
                <span className="notice-date">{c.updated_at.slice(0, 10)}</span>
                <h3>{c.title}</h3>
                {c.metadata.urgent && <span className="badge">重要</span>}
                <span className="text-link">展开详情</span>
              </summary>
              <div className="notice-body">
                <p className="preserve-text">{c.body}</p>
                <p className="muted">
                  发布单位：{String(c.metadata.unit || "会议组委会")} · 有效期至{" "}
                  {String(c.metadata.valid_until || "长期有效")}
                </p>
                {c.file_id && (
                  <a
                    className="button compact"
                    href={`/api/files/${c.file_id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    查看通知 PDF
                  </a>
                )}
              </div>
            </details>
          ))}
          {!notices.length && <Empty>暂无有效通知，请稍后再来查看。</Empty>}
        </div>
      )}
      {pathname === "/register-attendee" && <RegistrationForm />}
    </div>
  );
}

function RegistrationForm() {
  const action = useAction();
  const [done, setDone] = useState(false);
  const [values, setValues] = useState({
    name: "",
    email: "",
    organization: "",
    phone: "",
    accommodation: false,
  });
  if (done)
    return (
      <div className="panel registration-success">
        <Check size={36} />
        <h2>报名成功</h2>
        <p>你的参会信息已提交给组委会，期待与你相见。</p>
        <Link to="/schedule" className="button primary">
          查看会议日程
        </Link>
      </div>
    );
  return (
    <form
      className="panel form-narrow"
      onSubmit={async (e) => {
        e.preventDefault();
        const result = await action.run(() =>
          api("/public/registrations", json("POST", values)),
        );
        if (result) setDone(true);
      }}
    >
      <h2>参会信息</h2>
      <p className="muted">报名信息仅供组委会联系及参会安排使用。</p>
      <div className="form-grid">
        {(
          [
            ["name", "姓名"],
            ["email", "邮箱"],
            ["organization", "工作 / 学习单位"],
            ["phone", "联系电话"],
          ] as const
        ).map(([key, label]) => (
          <Field
            key={key}
            label={label}
            type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
            required
            value={values[key]}
            onChange={(e) => setValues({ ...values, [key]: e.target.value })}
          />
        ))}
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={values.accommodation}
          onChange={(e) =>
            setValues({ ...values, accommodation: e.target.checked })
          }
        />
        需要组委会协助联系住宿
      </label>
      <Feedback {...action} />
      <button className="button primary" disabled={action.busy}>
        提交报名
      </button>
    </form>
  );
}
