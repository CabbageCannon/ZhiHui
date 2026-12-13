export type Keyword = { zh: string; en: string };
export type Affiliation = {
  organization: string;
  department: string;
  postal_code: string;
};
export type Author = {
  id?: number;
  position?: number;
  name: string;
  pinyin: string;
  email: string;
  postal_code: string;
  is_first: boolean;
  corresponding_order: number | null;
  affiliations: Affiliation[];
};
export type User = {
  id: number;
  name: string;
  email: string;
  role: "admin" | "author" | "expert";
  gender: string;
  education: string;
  title: string;
  phone: string;
  organization: string;
  department: string;
  postal_code: string;
  address: string;
  homepage: string;
  biography: string;
  photo_file_id: number | null;
  is_reviewer: boolean;
  capacity: number;
  keywords: Keyword[];
  workload?: number;
};
export type Attachment = {
  id: number;
  kind: string;
  name: string;
  mime: string;
  size: number;
  url: string;
  created_at: string;
};
export type Review = {
  conformity: string;
  coverage: string;
  innovation: string;
  integrality: string;
  presentation: string;
  depth: string;
  english: string;
  organization: string;
  recommendation: string;
  reject_reasons: string[];
  comments: string;
  submitted: boolean;
  updated_at?: string;
};
export type Assignment = {
  id: number;
  paper_id: number;
  expert_id: number;
  expert_name: string;
  expert_email: string;
  published: boolean;
  submitted: boolean;
  score: number;
};
export type Paper = {
  id: number;
  number: string;
  type: string;
  title_zh: string;
  title_en: string;
  abstract_zh: string;
  abstract_en: string;
  status: string;
  status_label: string;
  version: number;
  keywords: Keyword[];
  authors: Author[];
  files: Attachment[];
  reviews: Review[];
  assignments?: Assignment[];
  decision_note: string;
  created_at: string;
  submitted_at: string | null;
};
export type PaperDraft = Pick<
  Paper,
  | "type"
  | "title_zh"
  | "title_en"
  | "abstract_zh"
  | "abstract_en"
  | "keywords"
  | "authors"
> & { version?: number };
export type Settings = {
  name: string;
  short_name: string;
  english_name: string;
  description: string;
  theme: string;
  requirements: string;
  submission_deadline: string;
  notification_date: string;
  final_deadline: string;
  start_date: string;
  end_date: string;
  location: string;
  venue: string;
  accommodation: string;
  contact_email: string;
  reviewers_per_paper: number;
};
export type Content = {
  id: number;
  kind: string;
  title: string;
  body: string;
  metadata: Record<string, string | number | boolean>;
  file_id: number | null;
  sort_order: number;
  updated_at: string;
};
export type Topic = {
  id: number;
  name: string;
  introduction: string;
  max_talks: number;
};
export type Talk = {
  id: number;
  topic_id: number;
  expert_id?: number;
  title: string;
  abstract: string;
  scheduled_at: string;
  location: string;
  file_id: number | null;
  expert?: User;
};
export type Conference = {
  settings: Settings;
  contents: Content[];
  experts: User[];
  topics: Topic[];
  talks: Talk[];
};
export type Page<T> = { items: T[]; total: number };
