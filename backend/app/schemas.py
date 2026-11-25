from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field

from app.models import AppointmentKind, DocumentKind, RecordKind, Sex, VitalKind


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------- auth


def _real_dob(d: date) -> date:
    if not date(1900, 1, 1) <= d <= date.today():
        raise ValueError("That date of birth isn't possible")
    return d


Dob = Annotated[date, AfterValidator(_real_dob)]


class SignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    full_name: str = Field(min_length=1, max_length=120)
    accept_terms: Literal[True]  # agreed to the terms and privacy policy
    # Optional: create the user's own (adult) health profile at signup.
    dob: Dob | None = None
    sex: Sex | None = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)
    code: str | None = Field(default=None, max_length=20)  # two-step login


class ClaimAccountIn(BaseModel):
    code: str = Field(min_length=4, max_length=40)
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    accept_terms: Literal[True]


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeOut(BaseModel):
    id: str
    email: str
    full_name: str
    own_profile_id: str | None
    needs_email_check: bool = False  # ask them to confirm their email
    two_step: bool = False


class OwnProfileIn(BaseModel):
    dob: Dob
    sex: Sex
    blood_group: str | None = Field(default=None, pattern="^(A|B|AB|O)[+-]$")


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class VerifyEmailIn(BaseModel):
    token: str = Field(max_length=600)


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    new_password: str = Field(min_length=8, max_length=200)
    code: str | None = Field(default=None, max_length=20)  # two-step login


class MeUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(max_length=200)
    new_password: str = Field(min_length=8, max_length=200)


class DeleteAccountIn(BaseModel):
    password: str = Field(max_length=200)


# ---------------------------------------------------------------- profiles


class ProfileIn(BaseModel):
    display_name: str = Field(max_length=120)
    dob: Dob
    sex: Sex
    blood_group: str | None = Field(default=None, pattern="^(A|B|AB|O)[+-]$")
    avatar: str | None = Field(default=None, max_length=16)  # an emoji, e.g. "🦊"
    home_language: str = Field(default="en", pattern="^(en|hi|kn|ta|te|mr)$")  # helps them learn English
    # For a child added after birth: treat doses due before today as already done (date unknown).
    vaccines_up_to_date: bool = True
    guardian_consent: Literal[True]  # they are the parent or guardian, and agree to this data being kept


class EmergencyContact(BaseModel):
    name: str = Field(max_length=120)
    phone: str = Field(max_length=30)
    relation: str | None = Field(default=None, max_length=40)


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    blood_group: str | None = Field(default=None, pattern="^(A|B|AB|O)[+-]$")
    avatar: str | None = Field(default=None, max_length=16)
    emergency_contacts: list[EmergencyContact] | None = None


class PrivacyIn(BaseModel):
    share_cycle_with_guardians: bool | None = None
    share_mood_with_guardians: bool | None = None


class PrivacyOut(ORM):
    share_cycle_with_guardians: bool
    share_mood_with_guardians: bool


class ProfileOut(ORM):
    id: str
    display_name: str
    dob: date
    sex: Sex
    blood_group: str | None
    avatar: str | None
    mascot: str | None = None
    home_language: str = "en"
    interests: list[str] = []
    dislikes: list[str] = []
    kid_color: str | None = None
    voice_input: bool = False
    age: int
    role: str  # caller's role on this profile
    window: str  # "child" | "adult" - which UI to render
    has_own_login: bool


class GuardianInviteIn(BaseModel):
    email: EmailStr
    relation: str = Field(default="parent", max_length=40)


class GuardianOut(BaseModel):
    user_id: str
    full_name: str
    email: str
    relation: str
    pending: bool = False  # invited, hasn't accepted yet


class InviteOut(BaseModel):
    id: str
    child: str
    relation: str
    invited_by: str


class ReminderPrefsIn(BaseModel):
    email: bool


class ReminderPrefsOut(BaseModel):
    email: bool
    push: bool
    email_available: bool
    push_key: str | None
    push_devices: int


class PushSubscriptionIn(BaseModel):
    endpoint: str = Field(max_length=700)
    p256dh: str = Field(max_length=120, pattern="^[A-Za-z0-9_=-]+$")
    auth: str = Field(max_length=60, pattern="^[A-Za-z0-9_=-]+$")


class PushUnsubscribeIn(BaseModel):
    endpoint: str = Field(max_length=700)


class SessionOut(BaseModel):
    id: str
    device: str
    since: datetime
    last_seen: datetime
    current: bool


class TwoStepStartIn(BaseModel):
    password: str = Field(max_length=200)


class TwoStepStartOut(BaseModel):
    secret: str
    uri: str


class TwoStepCodeIn(BaseModel):
    code: str = Field(max_length=20)


class TwoStepOffIn(BaseModel):
    password: str = Field(max_length=200)
    code: str = Field(default="", max_length=20)


class RecoveryCodesOut(BaseModel):
    codes: list[str]


class ChangeEmailIn(BaseModel):
    password: str = Field(max_length=200)
    new_email: EmailStr


class SupportIn(BaseModel):
    email: EmailStr
    topic: Literal["problem", "question", "privacy", "idea"]
    message: str = Field(min_length=5, max_length=4000)


class ShareIn(BaseModel):
    email: EmailStr
    scopes: list[str] = ["records:read"]


class ShareOut(BaseModel):
    user_id: str
    full_name: str
    email: str
    scopes: list[str]
    since: datetime


class AccessEntry(BaseModel):
    """One person's visits on one day, grouped so it reads like a diary rather than a server log."""

    who: str
    relation: str  # guardian | shared | you | child window
    day: date
    areas: list[str]
    views: int


class ClaimCodeOut(BaseModel):
    code: str
    expires_at: datetime


# ---------------------------------------------------------------- records


class RecordIn(BaseModel):
    kind: RecordKind
    title: str = Field(max_length=200)
    started_on: date | None = None
    ended_on: date | None = None
    severity: str | None = Field(default=None, max_length=20)
    notes: str | None = None


class RecordOut(ORM, RecordIn):
    id: str
    created_at: datetime


class DocumentOut(ORM):
    id: str
    kind: DocumentKind
    title: str
    filename: str
    content_type: str
    document_date: date | None
    extraction_status: str
    created_at: datetime


class Medication(BaseModel):
    name: str
    dose: str | None = None
    frequency: str | None = None
    days: int | None = Field(default=None, ge=1, le=3650)


class PrescriptionIn(BaseModel):
    document_id: str | None = None
    doctor_name: str | None = Field(default=None, max_length=120)
    prescribed_on: date
    diagnosis: str | None = Field(default=None, max_length=255)
    medications: list[Medication] = []
    notes: str | None = None


class PrescriptionOut(ORM, PrescriptionIn):
    id: str
    warnings: list[str] = []  # e.g. allergy matches, set on create


class LabIn(BaseModel):
    test_name: str = Field(max_length=120)
    value: float
    unit: str | None = Field(default=None, max_length=30)
    ref_low: float | None = None
    ref_high: float | None = None
    taken_on: date


class LabOut(ORM, LabIn):
    id: str
    document_id: str | None
    confirmed: bool
    flag: str | None = None  # "low" | "high" | None


class LabConfirmIn(BaseModel):
    ids: list[str]


class LabSeriesPoint(BaseModel):
    id: str
    taken_on: date
    value: float
    flag: str | None


class LabSeries(BaseModel):
    test_name: str
    unit: str | None
    ref_low: float | None
    ref_high: float | None
    points: list[LabSeriesPoint]


# ---------------------------------------------------------------- growth & puberty


class GrowthIn(BaseModel):
    measured_on: date
    height_cm: float | None = None
    weight_kg: float | None = None
    head_circumference_cm: float | None = None


class GrowthOut(ORM, GrowthIn):
    id: str
    bmi: float | None = None


class PubertyIn(BaseModel):
    milestone: str = Field(pattern="^(onset|first_period|voice_change|growth_spurt|other)$")
    occurred_on: date
    notes: str | None = None


class PubertyOut(ORM, PubertyIn):
    id: str


# ---------------------------------------------------------------- appointments & vaccines


class AppointmentIn(BaseModel):
    kind: AppointmentKind
    title: str = Field(max_length=200)
    due_on: date
    recurrence_months: int | None = Field(default=None, ge=1, le=600)
    provider_id: str | None = None
    notes: str | None = None


class AppointmentUpdate(BaseModel):
    status: str | None = Field(default=None, pattern="^(upcoming|done|skipped)$")
    due_on: date | None = None
    provider_id: str | None = None
    notes: str | None = None


class AppointmentOut(ORM, AppointmentIn):
    id: str
    status: str
    rule_key: str | None


class VaccinationOut(ORM):
    id: str
    vaccine: str
    dose: str
    due_on: date
    given_on: date | None
    done_before_joining: bool
    status: str = ""  # given | done_before | due | overdue | upcoming


class VaccinationPlanIn(BaseModel):
    due_on: date


class VaccinationGivenIn(BaseModel):
    given_on: date


# ---------------------------------------------------------------- learning


class ModuleOut(ORM):
    id: str
    slug: str
    title: str
    topic: str
    min_age: int
    body: str
    quiz: list[dict]
    kind: str = "read"
    activity: list[dict] = []
    status: str | None = None


class ModuleSummaryOut(BaseModel):
    title: str
    topic: str
    status: str


class PreferencesIn(BaseModel):
    mascot: str | None = Field(default=None, max_length=20)
    home_language: str | None = Field(default=None, pattern="^(en|hi|kn|ta|te|mr)$")
    interests: list[str] | None = Field(default=None, max_length=5)
    dislikes: list[str] | None = Field(default=None, max_length=12)
    kid_color: str | None = Field(default=None, max_length=20)
    voice_input: bool | None = None  # guardians only


class WordCard(BaseModel):
    word: str
    emoji: str | None = None
    meaning: str
    example: str
    translation: str | None
    level: int


class LearnedWord(WordCard):
    learned_on: date


class EnglishOut(BaseModel):
    home_language: str
    language_name: str
    speech_locale: str
    today: WordCard
    today_learned: bool
    learned: list[LearnedWord]
    streak: int
    glossary: list[WordCard]


class LearnWordIn(BaseModel):
    word: str = Field(max_length=40)


class ExitKidModeIn(BaseModel):
    password: str = Field(max_length=200)


class ProgressIn(BaseModel):
    status: str = Field(pattern="^(started|completed)$")
    score: int | None = None


# ---------------------------------------------------------------- AI


class ConversationOut(ORM):
    id: str
    profile_id: str
    persona: str
    title: str
    created_at: datetime


class ChatMessageOut(ORM):
    role: str
    content: str
    created_at: datetime


class ConversationPatch(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


# ---------------------------------------------------------------- dashboard


class DashboardCard(BaseModel):
    profile: ProfileOut
    upcoming: list[AppointmentOut] = []  # next 30 days
    vaccines_due: int = 0  # due within 14 days
    labs_to_review: int = 0  # AI-extracted values awaiting confirmation
    doses_pending_today: int = 0


class DashboardOut(BaseModel):
    profiles: list[DashboardCard]
    unread_notifications: int


class NotificationOut(ORM):
    id: str
    profile_id: str
    kind: str
    message: str
    read: bool
    created_at: datetime


# ---------------------------------------------------------------- care team


class ProviderIn(BaseModel):
    name: str = Field(max_length=120)
    specialty: str | None = Field(default=None, max_length=80)
    clinic: str | None = Field(default=None, max_length=160)
    phone: str | None = Field(default=None, max_length=30)
    address: str | None = Field(default=None, max_length=300)
    notes: str | None = None


class ProviderOut(ORM, ProviderIn):
    id: str


# ---------------------------------------------------------------- medications


_TIME = r"^([01]\d|2[0-3]):[0-5]\d$"


class MedicationIn(BaseModel):
    name: str = Field(max_length=120)
    dose: str | None = Field(default=None, max_length=60)
    times: list[Annotated[str, Field(pattern=_TIME)]] = ["08:00"]
    start_on: date
    end_on: date | None = None
    instructions: str | None = Field(default=None, max_length=255)
    prescription_id: str | None = None


class MedicationOut(ORM, MedicationIn):
    id: str
    stopped: bool
    active: bool = False


class FromPrescriptionIn(BaseModel):
    start_on: date | None = None  # default: the prescription date


class DoseIn(BaseModel):
    scheduled_on: date
    slot: str = Field(pattern=_TIME)
    status: str = Field(pattern="^(taken|skipped)$")


class DoseOut(BaseModel):
    medication_id: str
    name: str
    dose: str | None
    instructions: str | None
    slot: str
    status: str  # pending | taken | skipped | missed


class AdherenceOut(BaseModel):
    medication_id: str
    name: str
    scheduled: int
    taken: int
    skipped: int
    missed: int
    adherence_pct: float | None


# ---------------------------------------------------------------- vitals & symptoms


class VitalIn(BaseModel):
    kind: VitalKind
    value: float
    value2: float | None = None  # diastolic for blood pressure
    measured_at: datetime
    notes: str | None = Field(default=None, max_length=255)


class VitalOut(ORM, VitalIn):
    id: str
    flag: str | None = None
    unit: str = ""


class SymptomIn(BaseModel):
    symptom: str = Field(max_length=120)
    severity: int = Field(ge=1, le=5)
    started_on: date
    ended_on: date | None = None
    notes: str | None = None


class SymptomOut(ORM, SymptomIn):
    id: str


# ---------------------------------------------------------------- family history


class FamilyHistoryIn(BaseModel):
    relation: str = Field(max_length=40)
    condition: str = Field(max_length=40)
    age_at_diagnosis: int | None = Field(default=None, ge=0, le=120)
    notes: str | None = Field(default=None, max_length=255)


class FamilyHistoryOut(ORM, FamilyHistoryIn):
    id: str


# ---------------------------------------------------------------- cycle & mood


class CycleIn(BaseModel):
    start_on: date
    end_on: date | None = None
    flow: str | None = Field(default=None, pattern="^(light|medium|heavy)$")
    symptoms: list[str] = []
    notes: str | None = Field(default=None, max_length=255)


class CycleOut(ORM, CycleIn):
    id: str


class CycleInsights(BaseModel):
    entries: list[CycleOut]
    average_cycle_days: float | None
    average_period_days: float | None
    next_period_on: date | None
    irregular: bool
    notes: list[str]


class MoodIn(BaseModel):
    logged_on: date
    mood: int = Field(ge=1, le=5)
    sleep_hours: float | None = Field(default=None, ge=0, le=24)
    tags: list[str] = []
    note: str | None = None


class MoodOut(ORM, MoodIn):
    id: str


class MoodSummary(BaseModel):
    entries: list[MoodOut]
    average_mood_14d: float | None
    low_streak_days: int
    suggestion: str | None


# ---------------------------------------------------------------- emergency card


class EmergencyCard(BaseModel):
    name: str
    age: int
    sex: str
    blood_group: str | None
    allergies: list[str]
    conditions: list[str]
    current_medications: list[str]
    emergency_contacts: list[EmergencyContact]
    doctors: list[str]


class EmergencyLinkOut(BaseModel):
    token: str
    path: str  # put this in a QR code with your site's domain in front


class EmergencyLinkState(BaseModel):
    token: str | None
    path: str | None


# ---------------------------------------------------------------- timeline


class TimelineItem(BaseModel):
    on: date
    kind: str
    title: str
    detail: str | None = None
    ref_id: str
