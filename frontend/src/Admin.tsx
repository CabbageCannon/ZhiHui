import { useState } from "react";
import { Link } from "react-router-dom";
import { Download, Mail, Plus, Send, Shuffle, Users } from "lucide-react";
import { api, json, upload, useAction, useApi } from "./api";
import { ProfileFields, profilePayload } from "./Profile";
import type { Assignment, Page, Paper, User } from "./types";
import {
  Empty,
  Feedback,
  Field,
  Loading,
  PageHeading,
  Select,
  Status,
  formatDate,
} from "./ui";

export function AllocationPage() {
  const papers = useApi<Page<Paper>>("/admin/papers?limit=100");
  const experts = useApi<User[]>("/admin/experts");
  const mappings = useApi<Assignment[]>("/admin/assignments");
  const action = useAction();
  const [warnings, setWarnings] = useState<string[]>([]);
  const [similarities, setSimilarities] = useState<Record<number, number>>({});
  const [paperId, setPaperId] = useState("");
  const [expertId, setExpertId] = useState("");
  const reload = () => {
    papers.reload();
    experts.reload();
    mappings.reload();
  };
  async function generateDraft(strategy: "keyword" | "vector") {
    setWarnings([]);
    const result = await action.run(() =>
      api<{
        message: string;
        warnings: string[];
        similarities: Record<number, number>;
      }>(`/admin/assignments/auto?strategy=${strategy}`, json("POST")),
    );
    if (result) {
      setWarnings([result.message, ...result.warnings]);
      setSimilarities(result.similarities);
      reload();
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="REVIEW ALLOCATION"
        title="评审分配"
        description="按关键词或语义匹配专家，分配时检查利益冲突和评审容量。"
      />
      <div className="allocation-intro">
        <div>
          <Shuffle size={26} />
          <div>
            <h3>先生成草案，再发布任务</h3>
            <p>
              向量匹配使用论文标题、摘要、关键词和专家领域关键词。模型不可用时，会改用关键词匹配。
            </p>
          </div>
        </div>
        <div className="button-row">
          <button
            className="button"
            disabled={action.busy}
            onClick={() => generateDraft("keyword")}
          >
            <Shuffle size={17} />
            关键词生成草案
          </button>
          <button
            className="button"
            disabled={action.busy}
            onClick={() => generateDraft("vector")}
          >
            {action.busy ? "正在处理…" : "向量匹配生成草案"}
          </button>
          <button
            className="button primary"
            disabled={action.busy || !mappings.data?.some((m) => !m.published)}
            onClick={async () => {
              if (
                !window.confirm(
                  "确定发布全部草案？系统将重新检查人数、冲突和容量，发布后专家可见。",
                )
              )
                return;
              const r = await action.run(
                () =>
                  api<{ message: string }>(
                    "/admin/assignments/publish",
                    json("POST"),
                  ),
                "评审方案已发布",
              );
              if (r) {
                setWarnings([]);
                reload();
              }
            }}
          >
            <Send size={16} />
            发布评审方案
          </button>
        </div>
      </div>
      <Feedback
        error={action.error || papers.error || experts.error || mappings.error}
        message={action.message}
      />
      {warnings.length > 0 && (
        <div className="feedback warning">
          <div>
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        </div>
      )}
      <form
        className="panel inline-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await action.run(
            () =>
              api(
                "/admin/assignments",
                json("POST", {
                  paper_id: Number(paperId),
                  expert_id: Number(expertId),
                }),
              ),
            "草案映射已添加",
          );
          if (r) reload();
        }}
      >
        <Select
          label="待分配论文"
          value={paperId}
          required
          onChange={(e) => setPaperId(e.target.value)}
        >
          <option value="">选择已提交送审稿</option>
          {papers.data?.items
            .filter((p) => p.status === "submitted")
            .map((p) => (
              <option value={p.id} key={p.id}>
                {p.number} · {p.title_zh}
              </option>
            ))}
        </Select>
        <Select
          label="评审专家"
          value={expertId}
          required
          onChange={(e) => setExpertId(e.target.value)}
        >
          <option value="">选择评审专家</option>
          {experts.data
            ?.filter((e) => e.is_reviewer)
            .map((e) => (
              <option value={e.id} key={e.id}>
                {e.name} · {e.workload}/{e.capacity} · {e.organization}
              </option>
            ))}
        </Select>
        <button className="button" disabled={action.busy}>
          <Plus size={17} />
          添加映射
        </button>
      </form>
      <section className="panel">
        <div className="panel-heading">
          <h2>论文与专家映射</h2>
          <span className="muted">草案仅管理员可见</span>
        </div>
        {papers.loading || mappings.loading ? (
          <Loading />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>论文</th>
                  <th>状态</th>
                  <th>已分配专家</th>
                </tr>
              </thead>
              <tbody>
                {papers.data?.items
                  .filter((p) => p.status !== "draft")
                  .map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className="paper-number">{p.number}</span>
                        <Link
                          className="table-title"
                          to={`/work/papers/${p.id}`}
                        >
                          {p.title_zh}
                        </Link>
                        <div className="keyword-tags">
                          {p.keywords.map((k) => (
                            <span key={k.en}>{k.zh}</span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <Status status={p.status} />
                      </td>
                      <td>
                        <div className="mapping-chips">
                          {mappings.data
                            ?.filter((m) => m.paper_id === p.id)
                            .map((m) => (
                              <div
                                className={`mapping-chip ${m.published ? "published" : ""}`}
                                key={m.id}
                              >
                                <div>
                                  <strong>{m.expert_name}</strong>
                                  <small>
                                    {m.published
                                      ? m.submitted
                                        ? "已完成评审"
                                        : "已发布"
                                      : "未发布草案"}{" "}
                                    · 关键词命中 {m.score}
                                    {similarities[m.id] !== undefined &&
                                      ` · 语义相似度 ${similarities[m.id].toFixed(3)}`}
                                  </small>
                                </div>
                                {!m.published && (
                                  <button
                                    type="button"
                                    className="text-button danger-text"
                                    disabled={action.busy}
                                    onClick={async () => {
                                      if (
                                        !window.confirm("确定删除此草案映射？")
                                      )
                                        return;
                                      if (
                                        await action.run(
                                          () =>
                                            api(
                                              `/admin/assignments/${m.id}`,
                                              json("DELETE"),
                                            ),
                                          "映射已删除",
                                        )
                                      ) {
                                        setSimilarities((scores) => {
                                          const remaining = { ...scores };
                                          delete remaining[m.id];
                                          return remaining;
                                        });
                                        reload();
                                      }
                                    }}
                                  >
                                    移除
                                  </button>
                                )}
                              </div>
                            ))}
                        </div>
                        {!mappings.data?.some((m) => m.paper_id === p.id) && (
                          <small className="muted">尚未分配</small>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted">
          当前展示最多 100
          篇论文；更多论文可在论文管理中分页查看。容量按全部历史分配计数。
        </p>
      </section>
    </>
  );
}

const emptyExpert = (): User => ({
  id: 0,
  name: "",
  email: "",
  role: "expert",
  gender: "",
  education: "",
  title: "",
  phone: "",
  organization: "",
  department: "",
  postal_code: "",
  address: "",
  homepage: "",
  biography: "",
  photo_file_id: null,
  is_reviewer: true,
  capacity: 5,
  keywords: [],
});

export function ExpertsPage() {
  const resource = useApi<User[]>("/admin/experts");
  const [selected, setSelected] = useState<User>();
  const [editing, setEditing] = useState(false);
  const action = useAction();
  return (
    <>
      <PageHeading
        eyebrow="EXPERT DIRECTORY"
        title="专家管理"
        description="统一管理评审与主题报告专家，创建账户后自动处理通知邮件。"
        action={
          <button
            className="button primary"
            onClick={() => {
              setSelected(undefined);
              setEditing(true);
            }}
          >
            <Plus size={18} />
            新增专家
          </button>
        }
      />
      <Feedback {...action} />
      {editing ? (
        <ExpertForm
          key={selected?.id || 0}
          initial={selected || emptyExpert()}
          onDone={() => {
            setEditing(false);
            resource.reload();
          }}
        />
      ) : (
        <>
          <section className="panel">
            <div className="panel-heading">
              <h2>批量导入</h2>
              <a className="text-link" href="/expert-template.csv" download>
                <Download size={16} />
                下载 CSV 模板
              </a>
            </div>
            <p className="muted">
              支持 UTF-8
              CSV；姓名、邮箱、工作单位等字段可使用中文表头。关键词格式：中文|English;中文|English。整批校验成功后才导入。
            </p>
            <label className="field">
              <span>选择 CSV 文件（≤ 1 MiB）</span>
              <input
                type="file"
                accept=".csv"
                disabled={action.busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const r = await action.run(
                    () =>
                      upload<{ message: string }>(
                        "/admin/experts/import",
                        file,
                      ),
                    "批量导入完成，请检查邮件发件箱",
                  );
                  if (r) resource.reload();
                  e.target.value = "";
                }}
              />
            </label>
          </section>
          <section className="panel">
            <div className="panel-heading">
              <h2>专家名录</h2>
              <span className="badge">{resource.data?.length || 0} 位专家</span>
            </div>
            <Feedback error={resource.error} />
            {resource.loading ? (
              <Loading />
            ) : resource.data?.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>专家</th>
                      <th>工作单位</th>
                      <th>研究关键词</th>
                      <th>评审容量</th>
                      <th>角色</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resource.data.map((e) => (
                      <tr key={e.id}>
                        <td>
                          <strong>{e.name}</strong>
                          <small>{e.email}</small>
                        </td>
                        <td>
                          {e.organization}
                          <small>{e.department}</small>
                        </td>
                        <td>
                          <div className="keyword-tags">
                            {e.keywords.map((k) => (
                              <span key={k.en}>{k.zh}</span>
                            ))}
                          </div>
                        </td>
                        <td>
                          {e.workload} / {e.capacity}
                        </td>
                        <td>
                          <span className="badge">
                            {e.is_reviewer ? "可参与评审" : "仅主题报告"}
                          </span>
                        </td>
                        <td>
                          <button
                            className="text-button"
                            onClick={() => {
                              setSelected(e);
                              setEditing(true);
                            }}
                          >
                            编辑
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                action={
                  <button className="button" onClick={() => setEditing(true)}>
                    新增专家
                  </button>
                }
              >
                暂无专家，请录入或导入。
              </Empty>
            )}
          </section>
        </>
      )}
    </>
  );
}

function ExpertForm({
  initial,
  onDone,
}: {
  initial: User;
  onDone: () => void;
}) {
  const [value, setValue] = useState(initial);
  const action = useAction();
  const [savedId, setSavedId] = useState(initial.id);
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        const result = await action.run(
          () =>
            api<User>(
              savedId ? `/admin/experts/${savedId}` : "/admin/experts",
              json(savedId ? "PUT" : "POST", {
                ...profilePayload(value),
                email: value.email,
                capacity: value.capacity,
              }),
            ),
          "专家资料已保存；新账户请在发件箱查看邮件",
        );
        if (result) {
          setValue(result);
          setSavedId(result.id);
        }
      }}
    >
      <div className="panel-heading">
        <h2>{savedId ? "编辑专家信息" : "新增专家"}</h2>
        <button className="button compact" type="button" onClick={onDone}>
          返回名录
        </button>
      </div>
      <div className="form-grid">
        <Field
          label="账户邮箱"
          type="email"
          required
          disabled={!!savedId}
          value={value.email}
          onChange={(e) => setValue({ ...value, email: e.target.value })}
        />
        <Field
          label="可评审论文数上限"
          type="number"
          min={1}
          max={100}
          required
          value={value.capacity}
          onChange={(e) =>
            setValue({ ...value, capacity: Number(e.target.value) })
          }
        />
      </div>
      <ProfileFields value={value} onChange={setValue} expert />
      {savedId && (
        <label className="field">
          <span>专家照片（PNG / JPG）</span>
          {value.photo_file_id && (
            <img
              className="profile-photo"
              src={`/api/files/${value.photo_file_id}`}
              alt={value.name}
            />
          )}
          <input
            type="file"
            accept=".jpg,.jpeg,.png"
            disabled={action.busy}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const r = await action.run(
                () => upload<User>(`/admin/experts/${savedId}/photo`, file),
                "专家照片已更新",
              );
              if (r)
                setValue((v) => ({ ...v, photo_file_id: r.photo_file_id }));
              e.target.value = "";
            }}
          />
        </label>
      )}
      <Feedback {...action} />
      <button className="button primary" disabled={action.busy}>
        保存专家资料
      </button>
    </form>
  );
}

export function RegistrationList() {
  const resource = useApi<
    {
      id: number;
      name: string;
      email: string;
      organization: string;
      phone: string;
      accommodation: boolean;
      created_at: string;
    }[]
  >("/admin/registrations");
  return (
    <>
      <PageHeading
        eyebrow="ATTENDEES"
        title="参会名单"
        description="查看报名信息与住宿协助需求。"
      />
      <section className="panel">
        <div className="panel-heading">
          <h2>参会报名</h2>
          <span className="badge">{resource.data?.length || 0} 位参会者</span>
        </div>
        <Feedback error={resource.error} />
        {resource.loading ? (
          <Loading />
        ) : resource.data?.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "姓名",
                    "邮箱",
                    "单位",
                    "联系电话",
                    "住宿协助",
                    "报名日期",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resource.data.map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{r.email}</td>
                    <td>{r.organization}</td>
                    <td>{r.phone}</td>
                    <td>{r.accommodation ? "需要" : "不需要"}</td>
                    <td>{formatDate(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            action={
              <Link className="button" to="/register-attendee">
                查看报名页面
              </Link>
            }
          >
            暂无报名记录。
          </Empty>
        )}
      </section>
    </>
  );
}

type MailItem = {
  id: number;
  recipient: string;
  subject: string;
  body: string;
  status: string;
  error: string;
  created_at: string;
};
export function MailPage() {
  const resource = useApi<{ mode: string; items: MailItem[] }>("/admin/outbox");
  const action = useAction();
  const labels: Record<string, string> = {
    local: "本地演示",
    sent: "已发送",
    failed: "发送失败",
    pending: "待发送",
  };
  return (
    <>
      <PageHeading
        eyebrow="NOTIFICATION OUTBOX"
        title="邮件发件箱"
        description="账户密码、评审任务与录用结果的通知记录。"
      />
      <div className="feedback warning">
        <Mail size={21} />
        <span>
          {resource.data?.mode === "local"
            ? "当前为本地演示模式，邮件没有发往真实邮箱。展开账户邮件可查看初始密码；仅管理员可访问此页。"
            : "当前为 SMTP 模式。成功发送的初始密码邮件会清除敏感正文；发送失败可检查配置后重试。"}
        </span>
      </div>
      <Feedback
        error={resource.error || action.error}
        message={action.message}
      />
      <section className="panel">
        {resource.loading ? (
          <Loading />
        ) : resource.data?.items.length ? (
          <div className="mail-list">
            {resource.data.items.map((m) => (
              <details className="mail-item" key={m.id}>
                <summary>
                  <span className="mail-icon">
                    <Mail size={20} />
                  </span>
                  <div className="grow">
                    <strong>{m.subject}</strong>
                    <small>
                      收件人：{m.recipient} · {formatDate(m.created_at)}
                    </small>
                  </div>
                  <span
                    className={`badge ${m.status === "failed" ? "status-rejected" : ""}`}
                  >
                    {labels[m.status]}
                  </span>
                </summary>
                <div className="mail-body">
                  <pre>{m.body}</pre>
                  {m.error && <Feedback error={m.error} />}
                  {["failed", "local"].includes(m.status) && (
                    <button
                      className="button compact"
                      disabled={action.busy}
                      onClick={async () => {
                        if (
                          await action.run(
                            () =>
                              api(`/admin/outbox/${m.id}/retry`, json("POST")),
                            "邮件已重新处理",
                          )
                        )
                          resource.reload();
                      }}
                    >
                      重试发送
                    </button>
                  )}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <Empty>暂无邮件记录，注册或发布评审任务后会自动生成。</Empty>
        )}
      </section>
    </>
  );
}
