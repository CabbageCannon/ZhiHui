import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileText,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { api, json, upload, useAction, useApi } from "./api";
import { useApp } from "./context";
import { KeywordEditor } from "./Profile";
import type { Author, Page, Paper, PaperDraft } from "./types";
import {
  Area,
  AttachmentList,
  Empty,
  Feedback,
  Field,
  Loading,
  PageHeading,
  ReviewSummary,
  Select,
  Status,
  formatDate,
  statusLabels,
} from "./ui";

type Task = { id: number; paper: Paper; review: { submitted: boolean } | null };
type Stats = {
  papers: number;
  by_status: Record<string, number>;
  experts: number;
  registrations: number;
  pending_mails: number;
};

export function Dashboard() {
  const { user, conference } = useApp();
  const resource = useApi<Page<Paper> | Task[]>(
    user?.role === "expert"
      ? "/reviews"
      : user?.role === "admin"
        ? "/admin/papers?limit=5"
        : "/papers?limit=5",
  );
  const stats = useApi<Stats>(
    user?.role === "admin" ? "/admin/stats" : "/public/conference",
  );
  const tasks =
    user?.role === "expert" && Array.isArray(resource.data)
      ? resource.data
      : [];
  const papers =
    resource.data && !Array.isArray(resource.data)
      ? resource.data.items
      : tasks.map((t) => t.paper);
  const total =
    resource.data && !Array.isArray(resource.data)
      ? resource.data.total
      : tasks.length;
  const cards =
    user?.role === "admin"
      ? ([
          ["全部论文", stats.data?.papers || 0, FileText],
          ["待完成评审", stats.data?.by_status.reviewing || 0, ClipboardCheck],
          ["评审专家", stats.data?.experts || 0, Users],
          ["参会报名", stats.data?.registrations || 0, CalendarDays],
        ] as const)
      : user?.role === "expert"
        ? ([
            ["已分配任务", total, FileText],
            [
              "待评审",
              tasks.filter((t) => !t.review?.submitted).length,
              ClipboardCheck,
            ],
            [
              "已完成",
              tasks.filter((t) => t.review?.submitted).length,
              CheckCircle2,
            ],
            ["可评审容量", user.capacity, Users],
          ] as const)
        : ([
            ["我的论文", total, FileText],
            [
              "当前页草稿",
              papers.filter((p) => p.status === "draft").length,
              FilePlus2,
            ],
            [
              "当前页评审中",
              papers.filter((p) =>
                ["submitted", "reviewing"].includes(p.status),
              ).length,
              ClipboardCheck,
            ],
            [
              "当前页已录用",
              papers.filter((p) =>
                ["accepted", "final_submitted"].includes(p.status),
              ).length,
              CheckCircle2,
            ],
          ] as const);
  return (
    <>
      <PageHeading
        eyebrow="WORKSPACE OVERVIEW"
        title={`你好，${user?.name || "研究者"}`}
        description="在这里，专注每一步学术进展。"
        action={
          user?.role === "author" && (
            <Link className="button primary" to="/work/papers/new">
              <Plus size={18} />
              新建投稿
            </Link>
          )
        }
      />
      <section className="welcome-panel">
        <div>
          <span className="eyebrow">{conference?.settings.short_name}</span>
          <h2>
            {user?.role === "admin"
              ? "让每一次学术交流井然有序。"
              : user?.role === "expert"
                ? "让专业的判断，助力更好的研究。"
                : "每一份探索，都在向前。"}
          </h2>
          <p>{conference?.settings.name}</p>
          <span className="welcome-meta">
            <CalendarDays size={17} />
            投稿截止 {conference?.settings.submission_deadline} <span>·</span>{" "}
            {conference?.settings.location}
          </span>
        </div>
        <div className="welcome-symbol">
          <FileText size={70} strokeWidth={1} />
        </div>
      </section>
      <div className="stat-grid">
        {cards.map(([label, value, Icon]) => (
          <div className="stat-card" key={label}>
            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
            <span className="stat-icon">
              <Icon size={23} />
            </span>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>{user?.role === "expert" ? "当前评审任务" : "最近论文"}</h2>
          <Link
            className="text-link"
            to={user?.role === "expert" ? "/work/reviews" : "/work/papers"}
          >
            查看全部
          </Link>
        </div>
        <Feedback error={resource.error} />
        {resource.loading ? (
          <Loading />
        ) : (
          <PaperTable papers={papers} reviewer={user?.role === "expert"} />
        )}
      </section>
      <div className="dashboard-bottom">
        <section className="panel">
          <div className="panel-heading">
            <h3>会议重要日期</h3>
            <CalendarDays size={20} />
          </div>
          <div className="small-dates">
            {[
              ["投稿截止", conference?.settings.submission_deadline],
              ["录用通知", conference?.settings.notification_date],
              ["定稿截止", conference?.settings.final_deadline],
              ["会议开始", conference?.settings.start_date],
            ].map(([label, date]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{date}</strong>
              </div>
            ))}
          </div>
        </section>
        <section className="panel tinted">
          <span className="eyebrow">QUICK GUIDE</span>
          <h3>
            {user?.role === "admin"
              ? "发布前，检查评审草案。"
              : user?.role === "expert"
                ? "完善你的研究领域。"
                : "提交前，核对每一项信息。"}
          </h3>
          <p>
            {user?.role === "admin"
              ? "自动匹配会综合关键词、利益冲突和专家容量。请检查映射关系，确认人数完整后发布。"
              : user?.role === "expert"
                ? "在个人资料中维护中英文关键词，帮助系统分配与你的研究方向相关的论文。"
                : "准备中英文标题与摘要、3–5 组关键词、完整的作者和署名单位，上传正文后再提交送审。"}
          </p>
          <Link
            className="text-link"
            to={user?.role === "admin" ? "/work/allocation" : "/work/profile"}
          >
            {user?.role === "admin" ? "管理评审分配" : "完善个人资料"}
          </Link>
        </section>
      </div>
    </>
  );
}

export function PaperTable({
  papers,
  reviewer = false,
  onDelete,
}: {
  papers: Paper[];
  reviewer?: boolean;
  onDelete?: (paper: Paper) => void;
}) {
  if (!papers.length)
    return (
      <Empty
        action={
          <Link
            className="button compact"
            to={reviewer ? "/work/profile" : "/work/papers/new"}
          >
            {reviewer ? "完善评审领域" : "新建投稿"}
          </Link>
        }
      >
        暂无论文记录
      </Empty>
    );
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>论文信息</th>
            <th>作者 / 类型</th>
            <th>投稿日期</th>
            <th>论文状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {papers.map((p) => (
            <tr key={p.id}>
              <td className="paper-title-cell">
                <small className="paper-number">{p.number}</small>
                <Link to={`/work/papers/${p.id}`} className="table-title">
                  {p.title_zh || "未命名草稿"}
                </Link>
                <p className="table-abstract">
                  {p.abstract_zh || "尚未填写摘要"}
                </p>
              </td>
              <td>
                <span>
                  {p.authors.map((a) => a.name).join("、") || "未填写"}
                </span>
                <small>{p.type}</small>
              </td>
              <td className="nowrap">{formatDate(p.submitted_at)}</td>
              <td>
                <Status status={p.status} />
              </td>
              <td>
                <div className="table-actions">
                  <Link className="text-link" to={`/work/papers/${p.id}`}>
                    查看
                  </Link>
                  {reviewer ? (
                    <Link className="text-link" to="/work/reviews">
                      评审
                    </Link>
                  ) : (
                    p.status === "draft" && (
                      <>
                        <Link
                          className="text-link"
                          to={`/work/papers/${p.id}/edit`}
                        >
                          编辑
                        </Link>
                        {onDelete && (
                          <button
                            className="text-button danger-text"
                            onClick={() => onDelete(p)}
                          >
                            删除
                          </button>
                        )}
                      </>
                    )
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaperList() {
  const { user } = useApp();
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const admin = user?.role === "admin";
  const resource = useApi<Page<Paper>>(
    `${admin ? "/admin" : ""}/papers?limit=10&offset=${page * 10}&q=${encodeURIComponent(search)}&status=${status}`,
  );
  const action = useAction();
  if (user?.role === "expert")
    return (
      <Empty
        action={
          <Link to="/work/reviews" className="button">
            前往评审工作台
          </Link>
        }
      >
        请在评审工作台查看任务。
      </Empty>
    );
  return (
    <>
      <PageHeading
        eyebrow={admin ? "PAPER MANAGEMENT" : "MY SUBMISSIONS"}
        title={admin ? "论文管理" : "我的论文"}
        description={
          admin
            ? "查看投稿与评审进展，统一管理录用结果。"
            : "管理每一份研究成果，跟踪每一个投稿进展。"
        }
        action={
          !admin && (
            <Link className="button primary" to="/work/papers/new">
              <Plus size={18} />
              新建投稿
            </Link>
          )
        }
      />
      <section className="panel">
        <form
          className="filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(q);
            setPage(0);
          }}
        >
          <div className="search-input">
            <Search size={18} />
            <input
              aria-label="搜索论文"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索论文标题或编号"
            />
          </div>
          <select
            aria-label="论文状态"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(0);
            }}
          >
            <option value="">全部状态</option>
            {Object.entries(statusLabels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button className="button compact">搜索</button>
        </form>
        <Feedback
          error={resource.error || action.error}
          message={action.message}
        />
        {resource.loading ? (
          <Loading />
        ) : (
          <PaperTable
            papers={resource.data?.items || []}
            onDelete={
              !admin
                ? async (p) => {
                    if (
                      !window.confirm(
                        `确定删除草稿《${p.title_zh || "未命名"}》及其附件？`,
                      )
                    )
                      return;
                    if (
                      await action.run(
                        () => api(`/papers/${p.id}`, json("DELETE")),
                        "草稿已删除",
                      )
                    )
                      resource.reload();
                  }
                : undefined
            }
          />
        )}
        <div className="pagination">
          <span>共 {resource.data?.total || 0} 篇论文</span>
          <div>
            <button
              className="button compact"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </button>
            <span>第 {page + 1} 页</span>
            <button
              className="button compact"
              disabled={(page + 1) * 10 >= (resource.data?.total || 0)}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      </section>
    </>
  );
}

const blankAffiliation = () => ({
  organization: "",
  department: "",
  postal_code: "",
});
const blankAuthor = (): Author => ({
  name: "",
  pinyin: "",
  email: "",
  postal_code: "",
  is_first: false,
  corresponding_order: null,
  affiliations: [blankAffiliation()],
});
function toDraft(p: Paper): PaperDraft {
  return {
    version: p.version,
    type: p.type,
    title_zh: p.title_zh,
    title_en: p.title_en,
    abstract_zh: p.abstract_zh,
    abstract_en: p.abstract_en,
    keywords: p.keywords,
    authors: p.authors.map(({ id: _id, position: _pos, ...a }) => a),
  };
}

export function PaperEditor() {
  const { id } = useParams();
  const { user } = useApp();
  const navigate = useNavigate();
  const [paper, setPaper] = useState<Paper>();
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState<PaperDraft>({
    type: "研究论文",
    title_zh: "",
    title_en: "",
    abstract_zh: "",
    abstract_en: "",
    keywords: [
      { zh: "", en: "" },
      { zh: "", en: "" },
      { zh: "", en: "" },
    ],
    authors: [
      {
        ...blankAuthor(),
        name: user?.name || "",
        email: user?.email || "",
        postal_code: user?.postal_code || "",
        is_first: true,
        corresponding_order: 1,
        affiliations: [
          {
            organization: user?.organization || "",
            department: user?.department || "",
            postal_code: user?.postal_code || "",
          },
        ],
      },
    ],
  });
  const action = useAction();
  useEffect(() => {
    let active = true;
    if (id)
      api<Paper>(`/papers/${id}`)
        .then((p) => {
          if (active) {
            setPaper(p);
            setDraft(toDraft(p));
          }
        })
        .catch((e) => {
          if (active) setLoadError(e.message);
        });
    return () => {
      active = false;
    };
  }, [id]);
  const set = <K extends keyof PaperDraft>(key: K, value: PaperDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const setAuthor = (i: number, value: Author) =>
    set(
      "authors",
      draft.authors.map((a, j) => (j === i ? value : a)),
    );
  const normalizeCorrespondents = (authors: Author[]) => {
    const ordered = authors
      .filter((a) => a.corresponding_order !== null)
      .sort((a, b) => a.corresponding_order! - b.corresponding_order!);
    return authors.map((a) => ({
      ...a,
      corresponding_order:
        a.corresponding_order === null ? null : ordered.indexOf(a) + 1,
    }));
  };
  async function save() {
    const clean = {
      ...draft,
      keywords: draft.keywords.filter((k) => k.zh || k.en),
    };
    const saved = await api<Paper>(
      id ? `/papers/${id}` : "/papers",
      json(id ? "PUT" : "POST", clean),
    );
    setPaper(saved);
    setDraft(toDraft(saved));
    if (!id) navigate(`/work/papers/${saved.id}/edit`, { replace: true });
    return saved;
  }
  if (user?.role !== "author") return <Empty>请使用作者账号编辑投稿。</Empty>;
  if (loadError) return <Feedback error={loadError} />;
  if (id && !paper) return <Loading />;
  if (paper && paper.status !== "draft")
    return (
      <Empty
        action={
          <Link className="button" to={`/work/papers/${paper.id}`}>
            查看论文
          </Link>
        }
      >
        论文已经提交，无法编辑。
      </Empty>
    );
  return (
    <>
      <PageHeading
        eyebrow="MANUSCRIPT EDITOR"
        title={id ? "编辑论文" : "新建投稿"}
        description="可随时保存草稿；正式提交前请核对双语信息、作者与附件。"
        action={
          <Link className="button" to="/work/papers">
            返回列表
          </Link>
        }
      />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await action.run(save, "草稿已保存");
        }}
      >
        <div className="editor-layout">
          <div>
            <section className="panel">
              <div className="panel-heading">
                <h2>论文基本信息</h2>
                <span className="badge">
                  {paper?.number || "保存后生成论文编号"}
                </span>
              </div>
              <Select
                label="论文类型"
                value={draft.type}
                onChange={(e) => set("type", e.target.value)}
              >
                {["研究论文", "综述论文", "应用论文", "短文"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
              <Field
                label="中文标题"
                value={draft.title_zh}
                maxLength={500}
                onChange={(e) => set("title_zh", e.target.value)}
              />
              <Field
                label="English title"
                value={draft.title_en}
                maxLength={500}
                onChange={(e) => set("title_en", e.target.value)}
              />
              <Area
                label="中文摘要"
                value={draft.abstract_zh}
                maxLength={20000}
                onChange={(e) => set("abstract_zh", e.target.value)}
              />
              <Area
                label="English abstract"
                value={draft.abstract_en}
                maxLength={20000}
                onChange={(e) => set("abstract_en", e.target.value)}
              />
            </section>
            <section className="panel">
              <h2>领域关键词</h2>
              <p className="muted">
                正式提交需 3–5
                组互不重复的中英文关键词，专家匹配将使用这些关键词。
              </p>
              <KeywordEditor
                value={draft.keywords}
                onChange={(v) => set("keywords", v)}
                max={5}
              />
            </section>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>作者与署名单位</h2>
                  <p className="muted">
                    按论文署名顺序填写；共同第一作者可多选，通讯次序单独设置。
                  </p>
                </div>
                <button
                  type="button"
                  className="button compact"
                  onClick={() =>
                    set("authors", [...draft.authors, blankAuthor()])
                  }
                >
                  <Plus size={17} />
                  添加作者
                </button>
              </div>
              {draft.authors.map((a, i) => (
                <div className="author-editor" key={i}>
                  <div className="author-heading">
                    <h3>
                      作者 {i + 1}
                      {a.name && ` · ${a.name}`}
                    </h3>
                    <div>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`作者${i + 1}上移`}
                        disabled={i === 0}
                        onClick={() => {
                          const authors = [...draft.authors];
                          [authors[i - 1], authors[i]] = [
                            authors[i],
                            authors[i - 1],
                          ];
                          set("authors", authors);
                        }}
                      >
                        <ArrowUp size={18} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={`作者${i + 1}下移`}
                        disabled={i === draft.authors.length - 1}
                        onClick={() => {
                          const authors = [...draft.authors];
                          [authors[i], authors[i + 1]] = [
                            authors[i + 1],
                            authors[i],
                          ];
                          set("authors", authors);
                        }}
                      >
                        <ArrowDown size={18} />
                      </button>
                      <button
                        type="button"
                        className="text-button danger-text"
                        onClick={() => {
                          if (window.confirm("确定从草稿中移除此作者？"))
                            set(
                              "authors",
                              normalizeCorrespondents(
                                draft.authors.filter((_, j) => i !== j),
                              ),
                            );
                        }}
                      >
                        移除
                      </button>
                    </div>
                  </div>
                  <div className="form-grid">
                    {(
                      [
                        ["name", "作者姓名"],
                        ["pinyin", "姓名拼音"],
                        ["email", "邮箱"],
                        ["postal_code", "作者邮编"],
                      ] as const
                    ).map(([key, label]) => (
                      <Field
                        key={key}
                        label={label}
                        type={key === "email" ? "email" : "text"}
                        value={a[key]}
                        onChange={(e) =>
                          setAuthor(i, { ...a, [key]: e.target.value })
                        }
                      />
                    ))}
                  </div>
                  <div className="author-flags">
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={a.is_first}
                        onChange={(e) =>
                          setAuthor(i, { ...a, is_first: e.target.checked })
                        }
                      />
                      第一 / 共同第一作者
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={a.corresponding_order !== null}
                        onChange={(e) => {
                          const authors = draft.authors.map((v, j) =>
                            j === i
                              ? {
                                  ...v,
                                  corresponding_order: e.target.checked
                                    ? draft.authors.filter(
                                        (x) => x.corresponding_order !== null,
                                      ).length + 1
                                    : null,
                                }
                              : v,
                          );
                          set("authors", normalizeCorrespondents(authors));
                        }}
                      />
                      通讯作者
                    </label>
                    {a.corresponding_order !== null && (
                      <Select
                        label="通讯次序"
                        value={a.corresponding_order}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          set(
                            "authors",
                            draft.authors.map((v, j) =>
                              j === i
                                ? { ...v, corresponding_order: next }
                                : v.corresponding_order === next
                                  ? {
                                      ...v,
                                      corresponding_order:
                                        a.corresponding_order,
                                    }
                                  : v,
                            ),
                          );
                        }}
                      >
                        {draft.authors
                          .filter((v) => v.corresponding_order !== null)
                          .map((_, j) => (
                            <option key={j} value={j + 1}>
                              第 {j + 1} 通讯作者
                            </option>
                          ))}
                      </Select>
                    )}
                  </div>
                  <div className="affiliations">
                    <strong>署名单位（可多个）</strong>
                    {a.affiliations.map((unit, j) => (
                      <div className="affiliation-row" key={j}>
                        {(
                          [
                            ["organization", "一级单位"],
                            ["department", "二级单位"],
                            ["postal_code", "单位邮编"],
                          ] as const
                        ).map(([key, label]) => (
                          <Field
                            key={key}
                            label={label}
                            value={unit[key]}
                            onChange={(e) =>
                              setAuthor(i, {
                                ...a,
                                affiliations: a.affiliations.map((u, k) =>
                                  k === j ? { ...u, [key]: e.target.value } : u,
                                ),
                              })
                            }
                          />
                        ))}
                        <button
                          type="button"
                          className="text-button danger-text"
                          onClick={() =>
                            setAuthor(i, {
                              ...a,
                              affiliations: a.affiliations.filter(
                                (_, k) => k !== j,
                              ),
                            })
                          }
                        >
                          移除单位
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setAuthor(i, {
                          ...a,
                          affiliations: [...a.affiliations, blankAffiliation()],
                        })
                      }
                    >
                      添加署名单位
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </div>
          <aside className="editor-aside">
            <section className="panel">
              <h3>保存与提交</h3>
              <p>
                先保存草稿，再上传附件。提交送审后，论文内容与作者信息将冻结。
              </p>
              <Feedback {...action} />
              <button className="button primary full" disabled={action.busy}>
                {action.busy ? "正在处理…" : "保存草稿"}
              </button>
              {paper && (
                <Link className="button full" to={`/work/papers/${paper.id}`}>
                  预览与正式提交
                </Link>
              )}
              <small>草稿可分步完成，不要求一次填完。</small>
            </section>
            <section className="panel">
              <h3>论文附件</h3>
              <p className="muted">
                正文 PDF / Word，补充文件 PDF / Word / 图片；单个文件 ≤ 10 MiB。
              </p>
              {paper ? (
                <>
                  <AttachmentList
                    files={paper.files}
                    remove={async (fileId) => {
                      if (!window.confirm("确定删除该附件？")) return;
                      const result = await action.run(async () => {
                        await api(
                          `/papers/${paper.id}/files/${fileId}`,
                          json("DELETE"),
                        );
                        const p = await api<Paper>(`/papers/${paper.id}`);
                        setPaper(p);
                        setDraft((d) => ({ ...d, version: p.version }));
                        return p;
                      }, "附件已删除");
                      if (!result) return;
                    }}
                  />
                  {(["manuscript", "supplement"] as const).map((kind) => (
                    <label className="field" key={kind}>
                      <span>
                        {kind === "manuscript"
                          ? "上传 / 替换正文"
                          : "添加补充材料"}
                      </span>
                      <input
                        type="file"
                        disabled={action.busy}
                        accept={
                          kind === "manuscript"
                            ? ".pdf,.doc,.docx"
                            : ".pdf,.doc,.docx,.png,.jpg,.jpeg"
                        }
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          await action.run(async () => {
                            const saved = await save();
                            await upload(
                              `/papers/${saved.id}/files?kind=${kind}`,
                              file,
                            );
                            const refreshed = await api<Paper>(
                              `/papers/${saved.id}`,
                            );
                            setPaper(refreshed);
                            setDraft(toDraft(refreshed));
                            return refreshed;
                          }, "附件已上传");
                          e.target.value = "";
                        }}
                      />
                    </label>
                  ))}
                </>
              ) : (
                <div className="upload-placeholder">
                  <FilePlus2 size={30} />
                  <p>保存草稿后即可上传附件</p>
                </div>
              )}
            </section>
          </aside>
        </div>
      </form>
    </>
  );
}

type ReviewAnalysis = {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  disagreements: string[];
  suggestions: string[];
};

function ReviewAnalysisPanel({ paperId }: { paperId: number }) {
  const action = useAction();
  const [analysis, setAnalysis] = useState<ReviewAnalysis>();

  return (
    <section className="panel tinted" aria-labelledby="ai-review-title">
      <div className="panel-heading">
        <h3 id="ai-review-title">AI 评审意见分析</h3>
        <button
          type="button"
          className="button compact"
          disabled={action.busy}
          onClick={async () => {
            const result = await action.run(() =>
              api<ReviewAnalysis>(
                `/admin/papers/${paperId}/ai-analysis`,
                json("POST"),
              ),
            );
            if (result) setAnalysis(result);
          }}
        >
          {action.busy
            ? "正在分析…"
            : analysis || action.error
              ? "重新分析"
              : "AI 评审分析"}
        </button>
      </div>
      <p className="muted">将去标识化的评审意见发送至 DeepSeek，供管理员参考。</p>
      <Feedback error={action.error} />
      <div aria-live="polite">
        {analysis && (
          <>
            <h4>综合评价</h4>
            <p className="preserve-text">{analysis.summary}</p>
            {(
              [
                ["论文优势", analysis.strengths],
                ["主要不足", analysis.weaknesses],
                ["评审分歧", analysis.disagreements],
                ["处理建议", analysis.suggestions],
              ] as const
            ).map(([title, items]) => (
              <div key={title}>
                <h4>{title}</h4>
                {items.length ? (
                  <ul>
                    {items.map((item, index) => (
                      <li className="preserve-text" key={index}>
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">评审意见中未发现此项。</p>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

export function PaperDetail() {
  const { id } = useParams();
  const { user } = useApp();
  const resource = useApi<Paper>(`/papers/${id}`);
  const action = useAction();
  const [accepted, setAccepted] = useState(true);
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<number>();
  if (resource.error) return <Feedback error={resource.error} />;
  if (!resource.data) return <Loading />;
  const p = resource.data;
  const own = user?.role === "author";
  const previewFile =
    p.files.find((f) => f.id === preview) ||
    p.files.find((f) => f.mime === "application/pdf");
  return (
    <>
      <PageHeading
        eyebrow={p.number}
        title={p.title_zh || "未命名草稿"}
        description={p.title_en}
        action={
          <div className="button-row">
            <Link
              className="button"
              to={user?.role === "expert" ? "/work/reviews" : "/work/papers"}
            >
              返回列表
            </Link>
            {own && p.status === "draft" && (
              <Link className="button primary" to={`/work/papers/${p.id}/edit`}>
                编辑草稿
              </Link>
            )}
          </div>
        }
      />
      <Feedback {...action} />
      <div className="paper-detail-meta">
        <Status status={p.status} />
        <span>{p.type}</span>
        <span>投稿日期 {formatDate(p.submitted_at)}</span>
      </div>
      {own && p.status === "draft" && (
        <div className="submission-banner">
          <div>
            <strong>准备好提交了吗？</strong>
            <p>正式提交前，请确认双语信息、作者次序及正文文件完整无误。</p>
          </div>
          <button
            className="button primary"
            disabled={action.busy}
            onClick={async () => {
              if (
                !window.confirm(
                  "提交后将冻结论文信息和附件，确定正式提交送审？",
                )
              )
                return;
              const r = await action.run(
                () => api(`/papers/${p.id}/submit`, json("POST")),
                "论文已正式提交送审",
              );
              if (r) resource.reload();
            }}
          >
            提交送审
          </button>
        </div>
      )}
      <div className="paper-detail-grid">
        <div>
          <section className="panel">
            <h2>摘要</h2>
            <p className="preserve-text">
              {p.abstract_zh || "尚未填写中文摘要"}
            </p>
            <h3>Abstract</h3>
            <p className="preserve-text english-abstract">
              {p.abstract_en || "Not provided"}
            </p>
            <div className="keyword-tags">
              {p.keywords.map((k) => (
                <span key={k.zh}>
                  {k.zh} / {k.en}
                </span>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>作者与署名单位</h2>
            {p.authors.map((a, i) => (
              <div className="author-display" key={a.id || i}>
                <span className="avatar small">{i + 1}</span>
                <div>
                  <h3>
                    {a.name} <small>{a.pinyin}</small>
                    {a.is_first && (
                      <span className="badge">共同第一 / 第一作者</span>
                    )}
                    {a.corresponding_order && (
                      <span className="badge">
                        第 {a.corresponding_order} 通讯作者
                      </span>
                    )}
                  </h3>
                  <p>
                    {a.affiliations
                      .map(
                        (f) =>
                          `${f.organization} · ${f.department}（${f.postal_code}）`,
                      )
                      .join("；")}
                  </p>
                  <small className="muted">
                    {a.email || "未填写邮箱"} · 作者邮编 {a.postal_code}
                  </small>
                </div>
              </div>
            ))}
          </section>
          <section className="panel">
            <div className="panel-heading">
              <h2>附件与预览</h2>
              <span className="muted">正文与补充材料</span>
            </div>
            <AttachmentList files={p.files} />
            <div className="preview-tabs">
              {p.files
                .filter((f) =>
                  ["application/pdf", "image/png", "image/jpeg"].includes(
                    f.mime,
                  ),
                )
                .map((f) => (
                  <button
                    className={`button compact ${previewFile?.id === f.id ? "selected" : ""}`}
                    key={f.id}
                    onClick={() => setPreview(f.id)}
                  >
                    预览 {f.name}
                  </button>
                ))}
            </div>
            {previewFile &&
              (previewFile.mime.startsWith("image/") ? (
                <img
                  className="document-image"
                  src={previewFile.url}
                  alt={previewFile.name}
                />
              ) : (
                <iframe
                  className="pdf-preview"
                  title="论文附件预览"
                  src={previewFile.url}
                />
              ))}
            <small className="muted">
              Word / PPT 文件请下载后使用 Office 或 WPS 预览。
            </small>
          </section>
          {p.reviews.length > 0 && (
            <>
              <h2>匿名评审意见</h2>
              {user?.role === "admin" && p.status === "reviewed" && (
                <ReviewAnalysisPanel key={p.id} paperId={p.id} />
              )}
              {p.reviews.map((r, i) => (
                <ReviewSummary key={i} review={r} index={i} />
              ))}
            </>
          )}
        </div>
        <aside>
          <section className="panel">
            <h3>论文进展</h3>
            <ol className="progress-list">
              {[
                "draft",
                "submitted",
                "reviewing",
                "reviewed",
                p.status === "rejected" ? "rejected" : "accepted",
                "final_submitted",
              ].map((status, i) => {
                const order = [
                  "draft",
                  "submitted",
                  "reviewing",
                  "reviewed",
                  "accepted",
                  "final_submitted",
                ];
                const current =
                  p.status === "rejected" ? 4 : order.indexOf(p.status);
                return (
                  <li className={i <= current ? "complete" : ""} key={status}>
                    <span />
                    {statusLabels[status]}
                  </li>
                );
              })}
            </ol>
          </section>
          {p.decision_note && (
            <section className="panel tinted">
              <h3>组委会决定</h3>
              <p className="preserve-text">{p.decision_note}</p>
            </section>
          )}
          {own && p.status === "accepted" && (
            <section className="panel">
              <h3>提交最终定稿</h3>
              <p>请按评审意见修改正文；提交后会保留送审稿，并记录定稿版本。</p>
              <label className="field">
                <span>定稿正文（PDF / Word）</span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  disabled={action.busy}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (!window.confirm("确定将此文件作为最终定稿提交？")) {
                      e.target.value = "";
                      return;
                    }
                    if (
                      await action.run(
                        () => upload(`/papers/${p.id}/files?kind=final`, file),
                        "最终定稿已提交",
                      )
                    )
                      resource.reload();
                    e.target.value = "";
                  }}
                />
              </label>
            </section>
          )}
          {user?.role === "admin" && p.status === "reviewed" && (
            <form
              className="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!window.confirm("确定发布此录用结果并通知作者？")) return;
                if (
                  await action.run(
                    () =>
                      api(
                        `/admin/papers/${p.id}/decision`,
                        json("POST", { accepted, note }),
                      ),
                    "录用结果已发布",
                  )
                )
                  resource.reload();
              }}
            >
              <h3>录用决定</h3>
              <Select
                label="最终结果"
                value={String(accepted)}
                onChange={(e) => setAccepted(e.target.value === "true")}
              >
                <option value="true">录用</option>
                <option value="false">不录用</option>
              </Select>
              <Area
                label="决定说明 / 修改要求"
                required
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button className="button primary full" disabled={action.busy}>
                发布结果并通知作者
              </button>
            </form>
          )}
          {user?.role === "admin" && p.assignments && (
            <section className="panel">
              <h3>评审任务</h3>
              {p.assignments.map((a) => (
                <div className="assignment-detail" key={a.id}>
                  <strong>{a.expert_name}</strong>
                  <small>
                    {a.submitted
                      ? "评审已提交"
                      : a.published
                        ? "待完成评审"
                        : "未发布草案"}
                  </small>
                </div>
              ))}
              <Link className="text-link" to="/work/allocation">
                管理评审分配
              </Link>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
