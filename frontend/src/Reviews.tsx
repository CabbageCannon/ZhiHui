import { useState } from "react";
import { Link } from "react-router-dom";
import { api, json, useAction, useApi } from "./api";
import type { Paper, Review } from "./types";
import {
  Area,
  AttachmentList,
  Empty,
  Feedback,
  Loading,
  PageHeading,
  ReviewSummary,
  rejectReasons,
  reviewFields,
} from "./ui";

type ReviewTask = { id: number; paper: Paper; review: Review | null };
const emptyReview = (): Review => ({
  conformity: "",
  coverage: "",
  innovation: "",
  integrality: "",
  presentation: "",
  depth: "",
  english: "",
  organization: "",
  recommendation: "",
  reject_reasons: [],
  comments: "",
  submitted: false,
});

export function ReviewsPage() {
  const resource = useApi<ReviewTask[]>("/reviews");
  const [selected, setSelected] = useState<number>();
  if (resource.error) return <Feedback error={resource.error} />;
  if (!resource.data) return <Loading />;
  const task = resource.data.find((t) => t.id === selected);
  return (
    <>
      <PageHeading
        eyebrow="PEER REVIEW"
        title="评审工作台"
        description="严谨、独立、公正。感谢你为学术交流提供专业意见。"
      />
      {task ? (
        <ReviewForm
          key={task.id}
          task={task}
          back={() => {
            setSelected(undefined);
            resource.reload();
          }}
        />
      ) : (
        <section className="panel">
          <div className="panel-heading">
            <h2>我的评审任务</h2>
            <span className="badge">
              {resource.data.filter((t) => !t.review?.submitted).length}{" "}
              项待完成
            </span>
          </div>
          {resource.data.length ? (
            <div className="review-task-list">
              {resource.data.map((t) => (
                <article key={t.id} className="review-task">
                  <div>
                    <span className="paper-number">{t.paper.number}</span>
                    <h3>{t.paper.title_zh}</h3>
                    <p className="table-abstract">{t.paper.abstract_zh}</p>
                    <div className="keyword-tags">
                      {t.paper.keywords.map((k) => (
                        <span key={k.en}>{k.zh}</span>
                      ))}
                    </div>
                  </div>
                  <div className="review-task-actions">
                    <span
                      className={`badge ${t.review?.submitted ? "status-accepted" : ""}`}
                    >
                      {t.review?.submitted
                        ? "已完成评审"
                        : t.review
                          ? "评审草稿"
                          : "待评审"}
                    </span>
                    <button
                      className="button primary"
                      onClick={() => setSelected(t.id)}
                    >
                      {t.review?.submitted ? "查看评审" : "开始 / 继续评审"}
                    </button>
                    <Link
                      className="text-link"
                      to={`/work/papers/${t.paper.id}`}
                    >
                      查看论文详情
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              action={
                <Link to="/work/profile" className="button">
                  完善评审关键词
                </Link>
              }
            >
              暂无已发布的评审任务。
            </Empty>
          )}
        </section>
      )}
    </>
  );
}

function ReviewForm({ task, back }: { task: ReviewTask; back: () => void }) {
  const [review, setReview] = useState<Review>(task.review || emptyReview());
  const [submitted, setSubmitted] = useState(task.review?.submitted || false);
  const action = useAction();
  async function save(final: boolean) {
    if (final && !window.confirm("提交后不能再次修改评审意见，确定提交？"))
      return;
    const { submitted: _submitted, updated_at: _updated, ...values } = review;
    const result = await action.run(
      () =>
        api<Review>(
          `/reviews/${task.id}`,
          json("PUT", { ...values, submit: final }),
        ),
      final ? "评审已正式提交，感谢你的专业意见" : "评审草稿已保存",
    );
    if (result) {
      setReview(result);
      setSubmitted(result.submitted);
    }
  }
  return (
    <>
      <div className="panel-heading">
        <Link to={`/work/papers/${task.paper.id}`} className="text-link">
          {task.paper.number} · {task.paper.title_zh}
        </Link>
        <button className="button compact" onClick={back}>
          返回任务列表
        </button>
      </div>
      <div className="public-two-col">
        <div>
          <section className="panel">
            <h2>The Evaluation of the Paper</h2>
            <p className="muted">
              请独立完成以下评价；所有维度均为单选，拒稿原因可多选。
            </p>
            <AttachmentList
              files={task.paper.files.filter((f) => f.kind === "manuscript")}
            />
          </section>
          {submitted ? (
            <ReviewSummary review={review} index={0} />
          ) : (
            <form
              className="panel review-form"
              onSubmit={(e) => {
                e.preventDefault();
                save(true);
              }}
            >
              {reviewFields.map(([key, title, options], i) => (
                <fieldset key={key}>
                  <legend>
                    <span>{i + 1}.</span> {title}
                  </legend>
                  <div className="review-options">
                    {options.map(([value, label]) => (
                      <label key={value} className="radio-option">
                        <input
                          type="radio"
                          name={key}
                          required
                          checked={review[key] === value}
                          onChange={() =>
                            setReview({
                              ...review,
                              [key]: value,
                              ...(key === "recommendation" &&
                              !value.includes("reject")
                                ? { reject_reasons: [] }
                                : {}),
                            })
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              {review.recommendation.includes("reject") && (
                <fieldset>
                  <legend>Rejected · 拒稿原因</legend>
                  {rejectReasons.map(([key, label]) => (
                    <label className="check" key={key}>
                      <input
                        type="checkbox"
                        checked={review.reject_reasons.includes(key)}
                        onChange={(e) =>
                          setReview({
                            ...review,
                            reject_reasons: e.target.checked
                              ? [...review.reject_reasons, key]
                              : review.reject_reasons.filter((x) => x !== key),
                          })
                        }
                      />
                      {label}
                    </label>
                  ))}
                </fieldset>
              )}
              <Area
                label="Detailed Comments · 详细意见与修改建议"
                required
                minLength={10}
                value={review.comments}
                onChange={(e) =>
                  setReview({ ...review, comments: e.target.value })
                }
              />
              <Feedback {...action} />
              <div className="button-row">
                <button
                  className="button"
                  type="button"
                  disabled={action.busy}
                  onClick={() => save(false)}
                >
                  保存评审草稿
                </button>
                <button className="button primary" disabled={action.busy}>
                  正式提交评审
                </button>
              </div>
            </form>
          )}
        </div>
        <aside>
          <section className="panel tinted">
            <h3>评审须知</h3>
            <p>
              评审意见将匿名提供给作者。请给出具体、可执行的修改建议，避免在评语中包含个人姓名和联系方式。
            </p>
            <p>
              可先保存草稿，正式提交后意见冻结。全部专家完成评审后，由管理员作出录用决定。
            </p>
          </section>
          {submitted && <Feedback {...action} />}
        </aside>
      </div>
    </>
  );
}
