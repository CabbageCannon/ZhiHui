import {
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Info,
  LoaderCircle,
} from "lucide-react";
import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import type { Attachment, Review } from "./types";

export function Brand({ small = false }: { small?: boolean }) {
  return (
    <span className="brand">
      <span className="brand-symbol">
        <BookOpen size={small ? 22 : 25} strokeWidth={1.8} />
      </span>
      <span>
        知会
        <span className="brand-caption">
          {small ? "CONFERENCE" : "学术会议平台"}
        </span>
      </span>
    </span>
  );
}
export function Field({
  label,
  help,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; help?: string }) {
  return (
    <label className="field">
      <span>
        {label}
        {props.required && <b className="required"> *</b>}
      </span>
      <input {...props} />
      <small>{help}</small>
    </label>
  );
}
export function Area({
  label,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="field">
      <span>
        {label}
        {props.required && <b className="required"> *</b>}
      </span>
      <textarea rows={5} {...props} />
    </label>
  );
}
export function Select({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select {...props}>{children}</select>
    </label>
  );
}
export function Feedback({
  error,
  message,
}: {
  error?: string;
  message?: string;
}) {
  return (
    <>
      {error && (
        <div className="feedback error" role="alert">
          <Info size={18} />
          <span>{error}</span>
        </div>
      )}
      {message && (
        <div className="feedback success" role="status">
          <CheckCircle2 size={18} />
          <span>{message}</span>
        </div>
      )}
    </>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle size={22} />
      正在加载…
    </div>
  );
}
export function Empty({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <FileText size={30} />
      <p>{children}</p>
      {action}
    </div>
  );
}
export const statusLabels: Record<string, string> = {
  draft: "保存",
  submitted: "已提交送审稿",
  reviewing: "送审中",
  reviewed: "评审意见已返回",
  accepted: "已录用",
  rejected: "未录用",
  final_submitted: "已提交定稿",
};
export function Status({ status }: { status: string }) {
  return (
    <span className={`badge status-${status}`}>
      {statusLabels[status] || status}
    </span>
  );
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function AttachmentList({
  files,
  remove,
}: {
  files: Attachment[];
  remove?: (id: number) => void;
}) {
  return (
    <div className="file-list">
      {files.map((f) => (
        <div className="file-row" key={f.id}>
          <FileText size={20} />
          <div className="grow">
            <strong>{f.name}</strong>
            <small>
              {(
                {
                  manuscript: "送审正文",
                  supplement: "补充材料",
                  final: "最终定稿",
                } as Record<string, string>
              )[f.kind] || "附件"}{" "}
              · {(f.size / 1024).toFixed(1)} KB
            </small>
          </div>
          <a
            href={f.url}
            target="_blank"
            rel="noreferrer"
            className="text-link"
          >
            预览
          </a>
          <a
            href={f.url + "?download=true"}
            className="icon-button"
            aria-label={"下载" + f.name}
          >
            <Download size={18} />
          </a>
          {remove && (
            <button
              type="button"
              className="text-button danger-text"
              onClick={() => remove(f.id)}
            >
              删除
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
export const reviewFields = [
  [
    "conformity",
    "The Topic’s Conformity · 题目契合度",
    [
      ["very_well", "Match very well · 非常契合"],
      ["fairly", "Match fairly · 一般契合"],
      ["poorly", "Match poorly · 不契合"],
    ],
  ],
  [
    "coverage",
    "The Coverage of the Topic · 主题覆盖",
    [
      ["comprehensive", "Sufficiently comprehensive and balanced"],
      ["missing", "Important information is missing or superficially treated"],
      ["overstressed", "Certain parts significantly overstressed"],
    ],
  ],
  [
    "innovation",
    "Innovation · 创新性",
    [
      ["highly", "Highly innovative"],
      ["sufficiently", "Sufficiently innovative"],
      ["slightly", "Slightly innovative"],
      ["not_novel", "Not novel"],
    ],
  ],
  [
    "integrality",
    "Integrality · 完整性",
    [
      ["poor", "Poor"],
      ["fair", "Fair"],
      ["good", "Good"],
      ["outstanding", "Outstanding"],
    ],
  ],
  [
    "presentation",
    "The literary presentation · 文字表述",
    [
      ["totally", "Totally accessible"],
      ["mostly", "Mostly accessible"],
      ["partially", "Partially accessible"],
      ["inaccessible", "Inaccessible"],
    ],
  ],
  [
    "depth",
    "The technical depth · 技术深度",
    [
      ["superficial", "Superficial"],
      ["non_specialist", "Suitable for the non-specialist"],
      [
        "knowledgeable",
        "Appropriate for knowledgeable individuals working in the field",
      ],
      ["expert", "Suitable only for an expert"],
    ],
  ],
  [
    "english",
    "Presentation & English · 英文表达",
    [
      ["satisfactory", "Satisfactory"],
      ["needs_improvement", "Needs improvement"],
      ["poor", "Poor"],
    ],
  ],
  [
    "organization",
    "Overall organization · 整体组织",
    [
      ["satisfactory", "Satisfactory"],
      ["could_improve", "Could be improved"],
      ["poor", "Poor"],
    ],
  ],
  [
    "recommendation",
    "Recommendation for Publication · 录用建议",
    [
      ["strong_accept", "Strongly accept"],
      ["accept", "Accept"],
      ["weak_accept", "Weakly accept"],
      ["weak_reject", "Weakly reject"],
      ["reject", "Reject"],
      ["strong_reject", "Strongly reject"],
    ],
  ],
] as const;
export const rejectReasons = [
  ["quality", "论文质量或创新性不足"],
  ["rewrite", "需要重大改写，鼓励重新投稿"],
  ["topic", "不符合本会议主题，建议改投其他会议"],
] as const;
export function ReviewSummary({
  review,
  index,
}: {
  review: Review;
  index: number;
}) {
  return (
    <article className="panel">
      <h3>评审意见 {index + 1}</h3>
      <dl className="review-summary">
        {reviewFields.map(([key, title, options]) => (
          <div key={key}>
            <dt>{title}</dt>
            <dd>{options.find((o) => o[0] === review[key])?.[1] || "—"}</dd>
          </div>
        ))}
      </dl>
      {review.reject_reasons.length > 0 && (
        <p>
          {review.reject_reasons
            .map((r) => rejectReasons.find((x) => x[0] === r)?.[1])
            .join("；")}
        </p>
      )}
      <div className="quote-text">{review.comments}</div>
    </article>
  );
}
export function formatDate(value?: string | null) {
  return value ? value.slice(0, 10) : "—";
}
