from datetime import date
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Keyword(Input):
    zh: str = Field(min_length=1, max_length=100)
    en: str = Field(min_length=1, max_length=100)


class Register(Input):
    email: EmailStr


class Login(Register):
    password: str = Field(min_length=1, max_length=200)


class Password(Input):
    old_password: str
    new_password: str = Field(min_length=8, max_length=200)


class Profile(Input):
    name: str = Field(default="", max_length=100)
    gender: str = Field(default="", max_length=20)
    education: str = Field(default="", max_length=100)
    title: str = Field(default="", max_length=100)
    phone: str = Field(default="", max_length=40)
    organization: str = Field(default="", max_length=200)
    department: str = Field(default="", max_length=200)
    address: str = Field(default="", max_length=300)
    postal_code: str = Field(default="", max_length=20)
    homepage: str = Field(default="", max_length=500)
    biography: str = Field(default="", max_length=20000)
    is_reviewer: bool = False
    keywords: list[Keyword] = Field(default_factory=list, max_length=30)

    @field_validator("homepage")
    @classmethod
    def safe_homepage(cls, value):
        if value and not value.startswith(("https://", "http://")):
            raise ValueError("个人主页必须以 http:// 或 https:// 开头")
        return value


class ExpertInput(Profile):
    name: str = Field(min_length=1, max_length=100)
    organization: str = Field(min_length=1, max_length=200)
    email: EmailStr
    capacity: int = Field(default=5, ge=1, le=100)
    is_reviewer: bool = True


class AffiliationInput(Input):
    organization: str = Field(default="", max_length=200)
    department: str = Field(default="", max_length=200)
    postal_code: str = Field(default="", max_length=20)


class AuthorInput(Input):
    name: str = Field(default="", max_length=100)
    pinyin: str = Field(default="", max_length=150)
    email: str = Field(default="", max_length=254)
    postal_code: str = Field(default="", max_length=20)
    is_first: bool = False
    corresponding_order: int | None = Field(default=None, ge=1)
    affiliations: list[AffiliationInput] = Field(default_factory=list)

    @field_validator("email")
    @classmethod
    def valid_email(cls, value):
        if value:
            from pydantic import TypeAdapter

            return str(TypeAdapter(EmailStr).validate_python(value)).lower()
        return value


class PaperInput(Input):
    version: int | None = None
    type: Literal["研究论文", "综述论文", "应用论文", "短文"] = "研究论文"
    title_zh: str = Field(default="", max_length=500)
    title_en: str = Field(default="", max_length=500)
    abstract_zh: str = Field(default="", max_length=20000)
    abstract_en: str = Field(default="", max_length=20000)
    keywords: list[Keyword] = Field(default_factory=list, max_length=5)
    authors: list[AuthorInput] = Field(default_factory=list)


REVIEW_OPTIONS = {
    "conformity": ["very_well", "fairly", "poorly"],
    "coverage": ["comprehensive", "missing", "overstressed"],
    "innovation": ["highly", "sufficiently", "slightly", "not_novel"],
    "integrality": ["poor", "fair", "good", "outstanding"],
    "presentation": ["totally", "mostly", "partially", "inaccessible"],
    "depth": ["superficial", "non_specialist", "knowledgeable", "expert"],
    "english": ["satisfactory", "needs_improvement", "poor"],
    "organization": ["satisfactory", "could_improve", "poor"],
    "recommendation": [
        "strong_accept",
        "accept",
        "weak_accept",
        "weak_reject",
        "reject",
        "strong_reject",
    ],
}


class ReviewInput(Input):
    conformity: str = ""
    coverage: str = ""
    innovation: str = ""
    integrality: str = ""
    presentation: str = ""
    depth: str = ""
    english: str = ""
    organization: str = ""
    recommendation: str = ""
    reject_reasons: list[Literal["quality", "rewrite", "topic"]] = Field(
        default_factory=list
    )
    comments: str = Field(default="", max_length=20000)
    submit: bool = False

    @model_validator(mode="after")
    def validate_answers(self):
        for field, options in REVIEW_OPTIONS.items():
            value = getattr(self, field)
            if (self.submit or value) and value not in options:
                raise ValueError(f"请完成合法的评审选项：{field}")
        if self.submit and len(self.comments.strip()) < 10:
            raise ValueError("详细评审意见至少 10 个字符")
        if self.submit and "reject" in self.recommendation and not self.reject_reasons:
            raise ValueError("拒稿需选择至少一项原因")
        return self


class ReviewAnalysis(Input):
    summary: str = Field(min_length=1)
    strengths: list[str]
    weaknesses: list[str]
    disagreements: list[str]
    suggestions: list[str]


class Settings(Input):
    name: str = Field(min_length=1, max_length=200)
    short_name: str = Field(min_length=1, max_length=60)
    english_name: str = Field(min_length=1, max_length=300)
    description: str = Field(min_length=1, max_length=20000)
    theme: str = Field(min_length=1, max_length=10000)
    requirements: str = Field(min_length=1, max_length=10000)
    submission_deadline: date
    notification_date: date
    final_deadline: date
    start_date: date
    end_date: date
    location: str = Field(min_length=1, max_length=300)
    venue: str = Field(min_length=1, max_length=300)
    accommodation: str = Field(default="", max_length=10000)
    contact_email: EmailStr
    reviewers_per_paper: int = Field(default=2, ge=1, le=5)

    @model_validator(mode="after")
    def ordered_dates(self):
        if (
            not self.submission_deadline
            <= self.notification_date
            <= self.final_deadline
            <= self.start_date
            <= self.end_date
        ):
            raise ValueError(
                "日期须满足：投稿截止 ≤ 录用通知 ≤ 定稿截止 ≤ 会议开始 ≤ 会议结束"
            )
        return self


class ContentInput(Input):
    kind: Literal["notice", "committee", "sponsor", "resource", "schedule"]
    title: str = Field(min_length=1, max_length=300)
    body: str = Field(default="", max_length=20000)
    metadata: dict = Field(default_factory=dict)
    file_id: int | None = None
    sort_order: int = 0

    @model_validator(mode="after")
    def metadata_fields(self):
        allowed = {
            "unit",
            "valid_until",
            "urgent",
            "url",
            "role",
            "expert_id",
            "time",
            "location",
        }
        if set(self.metadata) - allowed:
            raise ValueError("不支持的内容属性")
        if len(str(self.metadata)) > 5000:
            raise ValueError("内容属性过长")
        url = self.metadata.get("url")
        if url and not str(url).startswith(("https://", "http://")):
            raise ValueError("链接必须以 http:// 或 https:// 开头")
        for key in ["unit", "valid_until", "url", "role", "time", "location"]:
            if key in self.metadata and not isinstance(self.metadata[key], str):
                raise ValueError(f"{key} 必须是文本")
        if self.metadata.get("valid_until"):
            self.metadata["valid_until"] = date.fromisoformat(
                self.metadata["valid_until"]
            ).isoformat()
        if self.metadata.get("expert_id") and (
            not isinstance(self.metadata["expert_id"], int)
            or isinstance(self.metadata["expert_id"], bool)
        ):
            raise ValueError("expert_id 必须是专家编号")
        if self.metadata.get("role") and self.metadata["role"] not in [
            "主席",
            "委员会成员",
            "主办单位",
            "协办单位",
        ]:
            raise ValueError("不支持的成员 / 组织角色")
        if "urgent" in self.metadata and not isinstance(self.metadata["urgent"], bool):
            raise ValueError("紧急标记必须为布尔值")
        return self


class TopicInput(Input):
    name: str = Field(min_length=1, max_length=200)
    introduction: str = Field(default="", max_length=10000)
    max_talks: int = Field(default=3, ge=1, le=100)


class TalkInput(Input):
    topic_id: int
    expert_id: int
    title: str = Field(min_length=1, max_length=300)
    abstract: str = Field(default="", max_length=10000)
    scheduled_at: str = Field(default="", max_length=100)
    location: str = Field(default="", max_length=200)
    file_id: int | None = None


class RegistrationInput(Register):
    name: str = Field(min_length=1, max_length=100)
    organization: str = Field(min_length=1, max_length=250)
    phone: str = Field(min_length=5, max_length=40)
    accommodation: bool = False


class MappingInput(Input):
    paper_id: int
    expert_id: int


class DecisionInput(Input):
    accepted: bool
    note: str = Field(min_length=1, max_length=10000)
