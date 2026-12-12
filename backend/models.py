from typing import List, Optional, Literal
from pydantic import BaseModel, Field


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


class UserProfile(BaseModel):
    skills: List[str] = Field(default_factory=list)
    interests: List[str] = Field(default_factory=list)
    categories: List[str] = Field(default_factory=list)
    preferences: UserPreferences = Field(default_factory=UserPreferences)


class DiscoverRequest(BaseModel):
    profile: UserProfile
    custom_urls: List[str] = Field(default_factory=list)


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
    priority: Literal["High", "Medium", "Low"] = "Medium"


class TimelineStep(BaseModel):
    when: str
    action: str


class PlanResponse(BaseModel):
    opportunity_id: str
    summary: str
    checklist: List[ChecklistItem]
    timeline: List[TimelineStep]
    tips: List[str]
