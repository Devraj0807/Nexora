from typing import List, Optional, Literal
from pydantic import BaseModel, Field, model_validator


CategoryType = Literal[
    "Hackathon",
    "Internship",
    "Scholarship",
    "Grant",
    "Startup Program",
]


class UserPreferences(BaseModel):
    remote_only: bool = False
    location: str = "Global"
    paid_or_prize_only: bool = False
    paid_only: Optional[bool] = None

    @property
    def requires_paid_or_prize(self) -> bool:
        return bool(self.paid_or_prize_only or self.paid_only)


class UserProfile(BaseModel):
    skills: List[str] = Field(default_factory=list)
    interests: List[str] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)
    preferences: UserPreferences = Field(default_factory=UserPreferences)


class DiscoverRequest(BaseModel):
    profile: Optional[UserProfile] = None
    skills: List[str] = Field(default_factory=list)
    interests: List[str] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)
    preferences: UserPreferences = Field(default_factory=UserPreferences)
    custom_urls: List[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _ensure_profile(self) -> "DiscoverRequest":
        if self.profile is None:
            self.profile = UserProfile(
                skills=self.skills,
                interests=self.interests,
                categories=self.categories,
                preferences=self.preferences,
            )
        return self


class SourceStatus(BaseModel):
    url: str
    category: str = "General"
    status: Literal["success", "failed"]
    count: int = 0
    streaming_url: Optional[str] = None
    error: Optional[str] = None


class Opportunity(BaseModel):
    id: str
    title: str
    organizer: str = "Unknown Organizer"
    category: str = "Hackathon"
    deadline: Optional[str] = None
    deadline_raw: str = "Not specified"
    eligibility: str = "See application page"
    reward: str = "Not listed"
    application_url: str
    source_url: str
    match_score: int = Field(default=50, ge=0, le=100)
    match_reason: str = ""
    tags: List[str] = Field(default_factory=list)


class DiscoverResponse(BaseModel):
    run_id: str
    duration_ms: int
    sources_checked: List[SourceStatus]
    opportunities: List[Opportunity]


class PlanOpportunityInput(BaseModel):
    id: str
    title: str
    organizer: str = "Unknown Organizer"
    category: str = "Hackathon"
    deadline: Optional[str] = None
    deadline_raw: Optional[str] = None
    eligibility: str = "See application page"
    reward: str = "Not listed"
    application_url: str = ""


class PlanRequest(BaseModel):
    profile: UserProfile
    opportunity: PlanOpportunityInput


class ChecklistItem(BaseModel):
    step: str
    task: Optional[str] = None
    priority: Literal["High", "Medium", "Low"] = "Medium"

    @model_validator(mode="after")
    def _sync_task(self) -> "ChecklistItem":
        if not self.task:
            self.task = self.step
        return self


class TimelineStep(BaseModel):
    when: str
    action: str
    label: Optional[str] = None

    @model_validator(mode="after")
    def _sync_label(self) -> "TimelineStep":
        if not self.label:
            self.label = self.action
        return self


class PlanResponse(BaseModel):
    opportunity_id: str
    summary: str
    checklist: List[ChecklistItem]
    timeline: List[TimelineStep]
    tips: List[str]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str
    history: List[ChatMessage] = Field(default_factory=list)
    profile: Optional[UserProfile] = None
    opportunities: List[Opportunity] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str
    recommended_ids: List[str] = Field(default_factory=list)
    discovered: Optional[DiscoverResponse] = None
