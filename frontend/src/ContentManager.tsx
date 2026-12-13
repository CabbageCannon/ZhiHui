import { useState } from "react";
import { Plus } from "lucide-react";
import { api, json, upload, useAction, useApi } from "./api";
import { useApp } from "./context";
import type { Attachment, Content, Settings, Talk, Topic, User } from "./types";
import {
  Area,
  Empty,
  Feedback,
  Field,
  Loading,
  PageHeading,
  Select,
} from "./ui";

const kinds: Record<string, string> = {
  notice: "重要通知",
  committee: "专家委员会",
  sponsor: "主协办单位",
  resource: "下载资料",
  schedule: "会议日程",
};

export function ContentManager() {
  const [tab, setTab] = useState("settings");
  const resource = useApi<Content[]>("/admin/contents");
  const [selected, setSelected] = useState<Content>();
  const [creating, setCreating] = useState(false);
  const action = useAction();
  const { refreshConference } = useApp();
  return (
    <>
      <PageHeading
        eyebrow="CONFERENCE CONTENT"
        title="会议内容"
        description="维护会议网站的日期、说明、通知和公开资料。"
      />
      <div className="tabs content-tabs">
        {Object.entries({ settings: "会议与日期", ...kinds }).map(
          ([key, label]) => (
            <button
              key={key}
              className={tab === key ? "active" : ""}
              onClick={() => {
                setTab(key);
                setSelected(undefined);
                setCreating(false);
              }}
            >
              {label}
            </button>
          ),
        )}
      </div>
      {tab === "settings" ? (
        <SettingsForm />
      ) : (
        <>
          <Feedback {...action} />
          {creating || selected ? (
            <ContentForm
              key={selected?.id || tab}
              kind={tab}
              initial={selected}
              done={() => {
                setCreating(false);
                setSelected(undefined);
                resource.reload();
                refreshConference();
              }}
            />
          ) : (
            <section className="panel">
              <div className="panel-heading">
                <h2>{kinds[tab]}</h2>
                <button
                  className="button primary compact"
                  onClick={() => setCreating(true)}
                >
                  <Plus size={17} />
                  新增{kinds[tab]}
                </button>
              </div>
              <Feedback error={resource.error} />
              {resource.loading ? (
                <Loading />
              ) : resource.data?.filter((c) => c.kind === tab).length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>标题 / 名称</th>
                        <th>说明</th>
                        <th>排序</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resource.data
                        .filter((c) => c.kind === tab)
                        .map((c) => (
                          <tr key={c.id}>
                            <td>
                              <strong>{c.title}</strong>
                              {c.metadata.role && (
                                <small>{String(c.metadata.role)}</small>
                              )}
                            </td>
                            <td>
                              <p className="table-abstract">{c.body}</p>
                              {c.file_id && (
                                <a
                                  className="text-link"
                                  href={`/api/files/${c.file_id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  查看附件
                                </a>
                              )}
                            </td>
                            <td>{c.sort_order}</td>
                            <td>
                              <div className="table-actions">
                                <button
                                  className="text-button"
                                  onClick={() => setSelected(c)}
                                >
                                  编辑
                                </button>
                                <button
                                  className="text-button danger-text"
                                  disabled={action.busy}
                                  onClick={async () => {
                                    if (!window.confirm("确定删除此公开内容？"))
                                      return;
                                    if (
                                      await action.run(
                                        () =>
                                          api(
                                            `/admin/contents/${c.id}`,
                                            json("DELETE"),
                                          ),
                                        "内容已删除",
                                      )
                                    ) {
                                      resource.reload();
                                      refreshConference();
                                    }
                                  }}
                                >
                                  删除
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty
                  action={
                    <button
                      className="button"
                      onClick={() => setCreating(true)}
                    >
                      添加第一条内容
                    </button>
                  }
                >
                  此栏目还没有内容。
                </Empty>
              )}
            </section>
          )}
        </>
      )}
    </>
  );
}

function SettingsForm() {
  const resource = useApi<Settings>("/admin/settings");
  if (resource.error) return <Feedback error={resource.error} />;
  if (!resource.data) return <Loading />;
  return <SettingsEditor initial={resource.data} />;
}

function SettingsEditor({ initial }: { initial: Settings }) {
  const [values, setValues] = useState(initial);
  const { refreshConference } = useApp();
  const action = useAction();
  const texts = [
    ["name", "会议全称"],
    ["short_name", "会议简称"],
    ["english_name", "英文名称"],
    ["location", "城市 / 地区"],
    ["venue", "具体会场"],
    ["contact_email", "组委会邮箱"],
  ] as const;
  const dates = [
    ["submission_deadline", "投稿截止"],
    ["notification_date", "录用通知日期"],
    ["final_deadline", "定稿截止"],
    ["start_date", "会议开始"],
    ["end_date", "会议结束"],
  ] as const;
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await action.run(
            () => api("/admin/settings", json("PUT", values)),
            "会议设置已保存",
          )
        )
          refreshConference();
      }}
    >
      <h2>会议与重要日期</h2>
      <div className="form-grid">
        {texts.map(([key, label]) => (
          <Field
            key={key}
            label={label}
            type={key === "contact_email" ? "email" : "text"}
            required
            value={values[key]}
            onChange={(e) => setValues({ ...values, [key]: e.target.value })}
          />
        ))}
      </div>
      {(
        [
          ["description", "会议简介"],
          ["theme", "征文主题（每行一个）"],
          ["requirements", "论文写作要求"],
          ["accommodation", "住宿与交通说明"],
        ] as const
      ).map(([key, label]) => (
        <Area
          key={key}
          label={label}
          required={key !== "accommodation"}
          value={values[key]}
          onChange={(e) => setValues({ ...values, [key]: e.target.value })}
        />
      ))}
      <h3>重要日期</h3>
      <p className="muted">
        日期应依次满足：投稿截止 ≤ 通知 ≤ 定稿 ≤ 会议开始 ≤ 会议结束。
      </p>
      <div className="form-grid">
        {dates.map(([key, label]) => (
          <Field
            key={key}
            label={label}
            type="date"
            required
            value={values[key]}
            onChange={(e) => setValues({ ...values, [key]: e.target.value })}
          />
        ))}
        <Field
          label="每篇论文评审专家数"
          type="number"
          min={1}
          max={5}
          required
          value={values.reviewers_per_paper}
          onChange={(e) =>
            setValues({
              ...values,
              reviewers_per_paper: Number(e.target.value),
            })
          }
        />
      </div>
      <Feedback {...action} />
      <button className="button primary" disabled={action.busy}>
        保存会议设置
      </button>
    </form>
  );
}

function AssetSelector({
  value,
  onChange,
  kind,
}: {
  value: number | null;
  onChange: (id: number | null) => void;
  kind: string;
}) {
  const resource = useApi<Attachment[]>("/admin/files");
  const action = useAction();
  const accept =
    kind === "notice"
      ? ".pdf"
      : ["sponsor", "committee"].includes(kind)
        ? ".png,.jpg,.jpeg"
        : kind === "talk"
          ? ".pdf,.ppt,.pptx"
          : ".pdf,.doc,.docx,.png,.jpg,.jpeg";
  const files = resource.data?.filter((f) =>
    accept.split(",").some((ext) => f.name.toLowerCase().endsWith(ext)),
  );
  return (
    <div className="asset-selector">
      <Select
        label="已上传附件"
        value={value || ""}
        onChange={(e) =>
          onChange(e.target.value ? Number(e.target.value) : null)
        }
      >
        <option value="">无附件</option>
        {files?.map((f) => (
          <option value={f.id} key={f.id}>
            {f.name}
          </option>
        ))}
      </Select>
      <label className="field">
        <span>上传新附件（单个 ≤ 10 MiB）</span>
        <input
          type="file"
          accept={accept}
          disabled={action.busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const r = await action.run(
              () => upload<Attachment>("/admin/files", file),
              "附件已上传；保存内容后才会公开",
            );
            if (r) {
              resource.reload();
              onChange(r.id);
            }
            e.target.value = "";
          }}
        />
      </label>
      <Feedback
        error={resource.error || action.error}
        message={action.message}
      />
    </div>
  );
}

function ContentForm({
  initial,
  kind,
  done,
}: {
  initial?: Content;
  kind: string;
  done: () => void;
}) {
  const [value, setValue] = useState<Omit<Content, "id" | "updated_at">>(
    initial
      ? {
          kind: initial.kind,
          title: initial.title,
          body: initial.body,
          metadata: initial.metadata,
          file_id: initial.file_id,
          sort_order: initial.sort_order,
        }
      : {
          kind,
          title: "",
          body: "",
          metadata:
            kind === "sponsor"
              ? { role: "主办单位" }
              : kind === "committee"
                ? { role: "委员会成员" }
                : {},
          file_id: null,
          sort_order: 0,
        },
  );
  const experts = useApi<User[]>("/admin/experts");
  const action = useAction();
  const meta = (key: string, val: string | number | boolean) =>
    setValue((v) => ({ ...v, metadata: { ...v.metadata, [key]: val } }));
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await action.run(() =>
            api(
              initial ? `/admin/contents/${initial.id}` : "/admin/contents",
              json(initial ? "PUT" : "POST", value),
            ),
          )
        )
          done();
      }}
    >
      <div className="panel-heading">
        <h2>
          {initial ? "编辑" : "新增"}
          {kinds[kind]}
        </h2>
        <button className="button compact" type="button" onClick={done}>
          返回列表
        </button>
      </div>
      <Field
        label={["sponsor", "committee"].includes(kind) ? "名称 / 姓名" : "标题"}
        required
        value={value.title}
        onChange={(e) => setValue({ ...value, title: e.target.value })}
      />
      <Area
        label="正文 / 简介"
        value={value.body}
        onChange={(e) => setValue({ ...value, body: e.target.value })}
      />
      <div className="form-grid">
        <Field
          label="排序值（较小的排在前面）"
          type="number"
          value={value.sort_order}
          onChange={(e) =>
            setValue({ ...value, sort_order: Number(e.target.value) })
          }
        />
        {kind === "notice" && (
          <>
            <Field
              label="发布单位"
              value={String(value.metadata.unit || "")}
              onChange={(e) => meta("unit", e.target.value)}
            />
            <Field
              label="有效期至（空为长期有效）"
              type="date"
              value={String(value.metadata.valid_until || "")}
              onChange={(e) => meta("valid_until", e.target.value)}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={!!value.metadata.urgent}
                onChange={(e) => meta("urgent", e.target.checked)}
              />
              标记为紧急通知
            </label>
          </>
        )}
        {["committee", "sponsor"].includes(kind) && (
          <>
            <Select
              label="分类 / 角色"
              value={String(value.metadata.role || "")}
              onChange={(e) => meta("role", e.target.value)}
            >
              {(kind === "committee"
                ? ["主席", "委员会成员"]
                : ["主办单位", "协办单位"]
              ).map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
            <Field
              label="外部链接（http / https）"
              type="url"
              value={String(value.metadata.url || "")}
              onChange={(e) => meta("url", e.target.value)}
            />
          </>
        )}
        {kind === "committee" && (
          <Select
            label="绑定专家档案（可选）"
            value={String(value.metadata.expert_id || "")}
            onChange={(e) =>
              meta("expert_id", e.target.value ? Number(e.target.value) : "")
            }
          >
            <option value="">不绑定，直接显示上方简介</option>
            {experts.data?.map((e) => (
              <option value={e.id} key={e.id}>
                {e.name} · {e.organization}
              </option>
            ))}
          </Select>
        )}
        {kind === "schedule" && (
          <>
            <Field
              label="日期与时段"
              value={String(value.metadata.time || "")}
              onChange={(e) => meta("time", e.target.value)}
              placeholder="2027-05-15 09:00–12:00"
            />
            <Field
              label="活动地点"
              value={String(value.metadata.location || "")}
              onChange={(e) => meta("location", e.target.value)}
            />
          </>
        )}
      </div>
      {kind !== "schedule" && (
        <AssetSelector
          kind={kind}
          value={value.file_id}
          onChange={(file_id) => setValue((v) => ({ ...v, file_id }))}
        />
      )}
      <Feedback {...action} />
      <button className="button primary" disabled={action.busy}>
        保存并更新网站
      </button>
    </form>
  );
}

export function TopicsManager() {
  const topics = useApi<Topic[]>("/admin/topics");
  const talks = useApi<Talk[]>("/admin/talks");
  const experts = useApi<User[]>("/admin/experts");
  const { refreshConference } = useApp();
  const [editor, setEditor] = useState<"topic" | "talk" | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<Topic>();
  const [selectedTalk, setSelectedTalk] = useState<Talk>();
  const action = useAction();
  const reload = () => {
    topics.reload();
    talks.reload();
    refreshConference();
    setEditor(null);
  };
  return (
    <>
      <PageHeading
        eyebrow="TOPICS & KEYNOTES"
        title="专题与报告"
        description="配置专题、主题报告专家、演示文稿及报告安排。"
        action={
          <div className="button-row">
            <button
              className="button"
              onClick={() => {
                setSelectedTopic(undefined);
                setEditor("topic");
              }}
            >
              新增专题
            </button>
            <button
              className="button primary"
              onClick={() => {
                setSelectedTalk(undefined);
                setEditor("talk");
              }}
            >
              <Plus size={18} />
              新增报告
            </button>
          </div>
        }
      />
      <Feedback
        error={action.error || topics.error || talks.error || experts.error}
        message={action.message}
      />
      {editor === "topic" ? (
        <TopicForm
          key={selectedTopic?.id || "new-topic"}
          initial={selectedTopic}
          done={reload}
        />
      ) : editor === "talk" ? (
        <TalkForm
          key={selectedTalk?.id || "new-talk"}
          initial={selectedTalk}
          topics={topics.data || []}
          experts={experts.data || []}
          done={reload}
        />
      ) : topics.loading || talks.loading ? (
        <Loading />
      ) : topics.data?.length ? (
        topics.data.map((topic) => (
          <section className="panel" key={topic.id}>
            <div className="panel-heading">
              <div>
                <h2>{topic.name}</h2>
                <p className="muted">
                  {topic.introduction} · 报告上限 {topic.max_talks} 场
                </p>
              </div>
              <div className="table-actions">
                <button
                  className="text-button"
                  onClick={() => {
                    setSelectedTopic(topic);
                    setEditor("topic");
                  }}
                >
                  编辑专题
                </button>
                <button
                  className="text-button danger-text"
                  disabled={action.busy}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "删除专题会同时删除该专题的全部报告，确定删除？",
                      )
                    )
                      return;
                    if (
                      await action.run(
                        () => api(`/admin/topics/${topic.id}`, json("DELETE")),
                        "专题已删除",
                      )
                    )
                      reload();
                  }}
                >
                  删除专题
                </button>
              </div>
            </div>
            {talks.data?.filter((t) => t.topic_id === topic.id).length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>主题报告</th>
                      <th>报告专家</th>
                      <th>安排</th>
                      <th>材料</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {talks.data
                      .filter((t) => t.topic_id === topic.id)
                      .map((t) => (
                        <tr key={t.id}>
                          <td>
                            <strong>{t.title}</strong>
                            <p className="table-abstract">{t.abstract}</p>
                          </td>
                          <td>
                            {
                              experts.data?.find((e) => e.id === t.expert_id)
                                ?.name
                            }
                          </td>
                          <td>
                            {t.scheduled_at}
                            <small>{t.location}</small>
                          </td>
                          <td>
                            {t.file_id ? (
                              <a
                                href={`/api/files/${t.file_id}`}
                                className="text-link"
                                target="_blank"
                                rel="noreferrer"
                              >
                                报告材料
                              </a>
                            ) : (
                              "未上传"
                            )}
                          </td>
                          <td>
                            <div className="table-actions">
                              <button
                                className="text-button"
                                onClick={() => {
                                  setSelectedTalk(t);
                                  setEditor("talk");
                                }}
                              >
                                编辑
                              </button>
                              <button
                                className="text-button danger-text"
                                onClick={async () => {
                                  if (!window.confirm("确定删除此主题报告？"))
                                    return;
                                  if (
                                    await action.run(
                                      () =>
                                        api(
                                          `/admin/talks/${t.id}`,
                                          json("DELETE"),
                                        ),
                                      "报告已删除",
                                    )
                                  )
                                    reload();
                                }}
                              >
                                删除
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                action={
                  <button
                    className="button"
                    onClick={() => {
                      setSelectedTalk(undefined);
                      setEditor("talk");
                    }}
                  >
                    添加报告
                  </button>
                }
              >
                此专题尚未安排报告。
              </Empty>
            )}
          </section>
        ))
      ) : (
        <Empty
          action={
            <button className="button" onClick={() => setEditor("topic")}>
              新增专题
            </button>
          }
        >
          先创建专题，再添加报告。
        </Empty>
      )}
    </>
  );
}

function TopicForm({ initial, done }: { initial?: Topic; done: () => void }) {
  const [value, setValue] = useState(
    initial
      ? {
          name: initial.name,
          introduction: initial.introduction,
          max_talks: initial.max_talks,
        }
      : { name: "", introduction: "", max_talks: 3 },
  );
  const action = useAction();
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await action.run(() =>
            api(
              initial ? `/admin/topics/${initial.id}` : "/admin/topics",
              json(initial ? "PUT" : "POST", value),
            ),
          )
        )
          done();
      }}
    >
      <div className="panel-heading">
        <h2>{initial ? "编辑专题" : "新增专题"}</h2>
        <button type="button" className="button compact" onClick={done}>
          取消
        </button>
      </div>
      <Field
        label="专题名称"
        required
        value={value.name}
        onChange={(e) => setValue({ ...value, name: e.target.value })}
      />
      <Area
        label="专题简介"
        value={value.introduction}
        onChange={(e) => setValue({ ...value, introduction: e.target.value })}
      />
      <Field
        label="主题报告数量上限"
        type="number"
        min={1}
        max={100}
        required
        value={value.max_talks}
        onChange={(e) =>
          setValue({ ...value, max_talks: Number(e.target.value) })
        }
      />
      <Feedback {...action} />
      <button className="button primary" disabled={action.busy}>
        保存专题
      </button>
    </form>
  );
}
function TalkForm({
  initial,
  topics,
  experts,
  done,
}: {
  initial?: Talk;
  topics: Topic[];
  experts: User[];
  done: () => void;
}) {
  const [value, setValue] = useState({
    topic_id: initial?.topic_id || topics[0]?.id || 0,
    expert_id: initial?.expert_id || experts[0]?.id || 0,
    title: initial?.title || "",
    abstract: initial?.abstract || "",
    scheduled_at: initial?.scheduled_at || "",
    location: initial?.location || "",
    file_id: initial?.file_id || null,
  });
  const action = useAction();
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await action.run(() =>
            api(
              initial ? `/admin/talks/${initial.id}` : "/admin/talks",
              json(initial ? "PUT" : "POST", value),
            ),
          )
        )
          done();
      }}
    >
      <div className="panel-heading">
        <h2>{initial ? "编辑报告" : "新增主题报告"}</h2>
        <button type="button" className="button compact" onClick={done}>
          取消
        </button>
      </div>
      <div className="form-grid">
        <Select
          label="所属专题"
          required
          value={value.topic_id || ""}
          onChange={(e) =>
            setValue({ ...value, topic_id: Number(e.target.value) })
          }
        >
          <option value="">请选择</option>
          {topics.map((t) => (
            <option value={t.id} key={t.id}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select
          label="报告专家"
          required
          value={value.expert_id || ""}
          onChange={(e) =>
            setValue({ ...value, expert_id: Number(e.target.value) })
          }
        >
          <option value="">请选择</option>
          {experts.map((e) => (
            <option value={e.id} key={e.id}>
              {e.name} · {e.organization}
            </option>
          ))}
        </Select>
      </div>
      <Field
        label="报告名称"
        required
        value={value.title}
        onChange={(e) => setValue({ ...value, title: e.target.value })}
      />
      <Area
        label="报告内容简介"
        value={value.abstract}
        onChange={(e) => setValue({ ...value, abstract: e.target.value })}
      />
      <div className="form-grid">
        <Field
          label="报告时间"
          type="datetime-local"
          value={value.scheduled_at.replace(" ", "T")}
          onChange={(e) => setValue({ ...value, scheduled_at: e.target.value })}
        />
        <Field
          label="报告地点"
          value={value.location}
          onChange={(e) => setValue({ ...value, location: e.target.value })}
        />
      </div>
      <AssetSelector
        kind="talk"
        value={value.file_id}
        onChange={(file_id) => setValue((v) => ({ ...v, file_id }))}
      />
      <Feedback {...action} />
      <button className="button primary" disabled={action.busy}>
        保存报告
      </button>
    </form>
  );
}
