"""Database models, grouped by domain: identity, health records, learning, AI, system."""

import uuid
from datetime import date, datetime, timezone
from enum import StrEnum

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, LargeBinary, String, Text, TypeDecorator, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _id() -> str:
    return uuid.uuid4().hex


def _now() -> datetime:
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """Timestamps stored as UTC and always returned timezone-aware.

    SQLite drops tzinfo, so without this a reading taken at 00:43 IST came back as a bare "19:13"
    that browsers read as local time. Naive inputs are treated as UTC.
    """

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        aware = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return aware.astimezone(timezone.utc)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


class TimestampMixin:
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=_now)


# ---------------------------------------------------------------- identity


class Sex(StrEnum):
    male = "male"
    female = "female"
    other = "other"


class User(TimestampMixin, Base):
    """A login identity: a guardian, an adult using the app for themselves, or a 14+ child."""

    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    # Bumped on password change / "log out everywhere" to invalidate old tokens.
    token_version: Mapped[int] = mapped_column(default=0)
    # "Forgot password": only a SHA-256 of the emailed token is kept, valid for an hour, used once.
    reset_token_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    reset_expires: Mapped[datetime | None] = mapped_column(UTCDateTime)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    terms_version: Mapped[str | None] = mapped_column(String(20))
    terms_accepted_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Reminders outside the app: off until the person turns them on.
    remind_email: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    remind_push: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    last_digest_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    # Two-step login. The secret is encrypted; recovery codes are hashed.
    totp_secret: Mapped[str | None] = mapped_column(String(255))
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    totp_last_step: Mapped[int | None] = mapped_column()
    recovery_hashes: Mapped[list[str]] = mapped_column(JSON, default=list, server_default="[]")


class UserSession(TimestampMixin, Base):
    """A signed-in device. Deleting the row signs it out."""

    __tablename__ = "user_sessions"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    device: Mapped[str] = mapped_column(String(80))
    last_seen: Mapped[datetime] = mapped_column(UTCDateTime, default=_now)


class PushSubscription(TimestampMixin, Base):
    """A browser that agreed to show notifications."""

    __tablename__ = "push_subscriptions"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    endpoint: Mapped[str] = mapped_column(String(700), unique=True)
    p256dh: Mapped[str] = mapped_column(String(120))
    auth: Mapped[str] = mapped_column(String(60))


class SupportMessage(TimestampMixin, Base):
    __tablename__ = "support_messages"

    email: Mapped[str] = mapped_column(String(255))
    topic: Mapped[str] = mapped_column(String(30))
    message: Mapped[str] = mapped_column(Text)


class Profile(TimestampMixin, Base):
    """A person whose health is tracked. Children start without an owner; they gain one at 14."""

    __tablename__ = "profiles"

    display_name: Mapped[str] = mapped_column(String(120))
    dob: Mapped[date] = mapped_column(Date)
    sex: Mapped[Sex] = mapped_column(String(10))
    blood_group: Mapped[str | None] = mapped_column(String(5))
    avatar: Mapped[str | None] = mapped_column(String(16))  # an emoji shown on family cards / child window
    mascot: Mapped[str | None] = mapped_column(String(20))  # the child-window buddy they picked, e.g. "fox"
    home_language: Mapped[str] = mapped_column(String(5), default="en", server_default="en")  # en|hi|kn|ta|te|mr...
    # Child window personalisation, picked by the child (or a grown-up for toddlers).
    interests: Mapped[list[str]] = mapped_column(JSON, default=list, server_default="[]")
    dislikes: Mapped[list[str]] = mapped_column(JSON, default=list, server_default="[]")
    kid_color: Mapped[str | None] = mapped_column(String(20))
    # Talking to the buddy uses the browser's speech service (Chrome sends audio to Google): a guardian opts in.
    voice_input: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")
    owner_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), unique=True)
    # [{"name": "Mum", "phone": "+91...", "relation": "mother"}]
    emergency_contacts: Mapped[list[dict]] = mapped_column(JSON, default=list)
    # Secret for the public emergency-card link (QR). NULL = card link disabled.
    emergency_token: Mapped[str | None] = mapped_column(String(64), unique=True)
    # Period and mood logs are private to the person unless they opt in to sharing.
    share_cycle_with_guardians: Mapped[bool] = mapped_column(Boolean, default=False)
    share_mood_with_guardians: Mapped[bool] = mapped_column(Boolean, default=False)
    # One-time code a guardian hands to a 14+ child so they can create their own login.
    claim_code_hash: Mapped[str | None] = mapped_column(String(255))
    claim_code_expires: Mapped[datetime | None] = mapped_column(UTCDateTime)

    guardianships: Mapped[list["Guardianship"]] = relationship(back_populates="profile", cascade="all, delete-orphan")


class Guardianship(TimestampMixin, Base):
    """Every active guardian has equal rights. Access lapses automatically at 18."""

    __tablename__ = "guardianships"
    __table_args__ = (UniqueConstraint("guardian_user_id", "profile_id"),)

    guardian_user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    relation: Mapped[str] = mapped_column(String(40), default="parent")
    # When they agreed, as parent or guardian, to this child's data being kept here. NULL = before this was asked.
    consented_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    profile: Mapped[Profile] = relationship(back_populates="guardianships")
    guardian: Mapped[User] = relationship()


class GuardianInvite(TimestampMixin, Base):
    """Someone asked to become a guardian. Nothing is shared until they accept."""

    __tablename__ = "guardian_invites"
    __table_args__ = (UniqueConstraint("user_id", "profile_id"),)

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    invited_by: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    relation: Mapped[str] = mapped_column(String(40), default="parent")

    profile: Mapped[Profile] = relationship()
    inviter: Mapped[User] = relationship(foreign_keys=[invited_by])
    user: Mapped[User] = relationship(foreign_keys=[user_id])


class AccessGrant(TimestampMixin, Base):
    """Opt-in sharing by an adult (e.g. an 18+ who keeps parents in the loop)."""

    __tablename__ = "access_grants"
    __table_args__ = (UniqueConstraint("grantee_user_id", "profile_id"),)

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    grantee_user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    scopes: Mapped[list[str]] = mapped_column(JSON, default=list)


# ---------------------------------------------------------------- health records


class RecordKind(StrEnum):
    illness = "illness"
    allergy = "allergy"
    condition = "condition"
    surgery = "surgery"
    injury = "injury"


class MedicalRecord(TimestampMixin, Base):
    __tablename__ = "medical_records"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    kind: Mapped[RecordKind] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    started_on: Mapped[date | None] = mapped_column(Date)
    ended_on: Mapped[date | None] = mapped_column(Date)
    severity: Mapped[str | None] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str] = mapped_column(String(80))  # Actor.key, e.g. "user:<32 hex>"


class DocumentKind(StrEnum):
    report = "report"
    prescription = "prescription"
    scan = "scan"
    other = "other"


class Document(TimestampMixin, Base):
    __tablename__ = "documents"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    kind: Mapped[DocumentKind] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    filename: Mapped[str] = mapped_column(String(255))
    content_type: Mapped[str] = mapped_column(String(100))
    storage_key: Mapped[str] = mapped_column(String(255))
    document_date: Mapped[date | None] = mapped_column(Date)
    extraction_status: Mapped[str] = mapped_column(String(20), default="none")  # none|done|failed
    uploaded_by: Mapped[str] = mapped_column(String(80))


class Prescription(TimestampMixin, Base):
    __tablename__ = "prescriptions"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    document_id: Mapped[str | None] = mapped_column(ForeignKey("documents.id", ondelete="SET NULL"))
    doctor_name: Mapped[str | None] = mapped_column(String(120))
    prescribed_on: Mapped[date] = mapped_column(Date)
    diagnosis: Mapped[str | None] = mapped_column(String(255))
    # [{"name": "Amoxicillin", "dose": "250mg", "frequency": "3x/day", "days": 5}]
    medications: Mapped[list[dict]] = mapped_column(JSON, default=list)
    notes: Mapped[str | None] = mapped_column(Text)


class LabResult(TimestampMixin, Base):
    __tablename__ = "lab_results"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    document_id: Mapped[str | None] = mapped_column(ForeignKey("documents.id", ondelete="SET NULL"))
    test_name: Mapped[str] = mapped_column(String(120), index=True)
    value: Mapped[float] = mapped_column(Float)
    unit: Mapped[str | None] = mapped_column(String(30))
    ref_low: Mapped[float | None] = mapped_column(Float)
    ref_high: Mapped[float | None] = mapped_column(Float)
    taken_on: Mapped[date] = mapped_column(Date)
    # AI-extracted values stay unconfirmed until a human checks them; graphs only use confirmed ones.
    confirmed: Mapped[bool] = mapped_column(Boolean, default=True)


class GrowthEntry(TimestampMixin, Base):
    __tablename__ = "growth_entries"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    measured_on: Mapped[date] = mapped_column(Date)
    height_cm: Mapped[float | None] = mapped_column(Float)
    weight_kg: Mapped[float | None] = mapped_column(Float)
    head_circumference_cm: Mapped[float | None] = mapped_column(Float)


class PubertyEvent(TimestampMixin, Base):
    __tablename__ = "puberty_events"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    # onset | first_period | voice_change | growth_spurt | other
    milestone: Mapped[str] = mapped_column(String(40))
    occurred_on: Mapped[date] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)
    entered_by: Mapped[str] = mapped_column(String(80))


class AppointmentKind(StrEnum):
    checkup = "checkup"
    test = "test"
    dental = "dental"
    eye = "eye"
    specialist = "specialist"
    other = "other"


class Appointment(TimestampMixin, Base):
    __tablename__ = "appointments"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    kind: Mapped[AppointmentKind] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(200))
    due_on: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(20), default="upcoming")  # upcoming|done|skipped
    recurrence_months: Mapped[int | None]
    rule_key: Mapped[str | None] = mapped_column(String(60))  # set when generated from a screening rule
    provider_id: Mapped[str | None] = mapped_column(ForeignKey("care_providers.id", ondelete="SET NULL"))
    notes: Mapped[str | None] = mapped_column(Text)


class Vaccination(TimestampMixin, Base):
    __tablename__ = "vaccinations"
    __table_args__ = (UniqueConstraint("profile_id", "vaccine", "dose"),)

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    vaccine: Mapped[str] = mapped_column(String(80))
    dose: Mapped[str] = mapped_column(String(30))
    due_on: Mapped[date] = mapped_column(Date)
    given_on: Mapped[date | None] = mapped_column(Date)
    # Child joined the app later and the parent said vaccines were up to date: done, date unknown.
    done_before_joining: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")


class CareProvider(TimestampMixin, Base):
    """A doctor, clinic, lab or hospital in this person's care team."""

    __tablename__ = "care_providers"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    specialty: Mapped[str | None] = mapped_column(String(80))  # paediatrician, dentist, lab...
    clinic: Mapped[str | None] = mapped_column(String(160))
    phone: Mapped[str | None] = mapped_column(String(30))
    address: Mapped[str | None] = mapped_column(String(300))
    notes: Mapped[str | None] = mapped_column(Text)


class Medication(TimestampMixin, Base):
    """A medicine course with daily dose times, e.g. Amoxicillin 250mg at 08:00/14:00/20:00 for 5 days."""

    __tablename__ = "medications"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    prescription_id: Mapped[str | None] = mapped_column(ForeignKey("prescriptions.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(120))
    dose: Mapped[str | None] = mapped_column(String(60))
    times: Mapped[list[str]] = mapped_column(JSON, default=list)  # ["08:00", "20:00"]
    start_on: Mapped[date] = mapped_column(Date)
    end_on: Mapped[date | None] = mapped_column(Date)  # NULL = ongoing
    instructions: Mapped[str | None] = mapped_column(String(255))  # "after food"
    stopped: Mapped[bool] = mapped_column(Boolean, default=False)


class DoseLog(TimestampMixin, Base):
    __tablename__ = "dose_logs"
    __table_args__ = (UniqueConstraint("medication_id", "scheduled_on", "slot"),)

    medication_id: Mapped[str] = mapped_column(ForeignKey("medications.id", ondelete="CASCADE"), index=True)
    scheduled_on: Mapped[date] = mapped_column(Date)
    slot: Mapped[str] = mapped_column(String(5))  # "08:00"
    status: Mapped[str] = mapped_column(String(10))  # taken | skipped
    logged_by: Mapped[str] = mapped_column(String(80))


class VitalKind(StrEnum):
    blood_pressure = "blood_pressure"  # value = systolic, value2 = diastolic (mmHg)
    heart_rate = "heart_rate"  # bpm
    temperature = "temperature"  # °C
    spo2 = "spo2"  # %
    sugar_fasting = "sugar_fasting"  # mg/dL
    sugar_post_meal = "sugar_post_meal"  # mg/dL
    sugar_random = "sugar_random"  # mg/dL
    weight = "weight"  # kg


class VitalReading(TimestampMixin, Base):
    __tablename__ = "vital_readings"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    kind: Mapped[VitalKind] = mapped_column(String(20), index=True)
    value: Mapped[float] = mapped_column(Float)
    value2: Mapped[float | None] = mapped_column(Float)
    measured_at: Mapped[datetime] = mapped_column(UTCDateTime)
    notes: Mapped[str | None] = mapped_column(String(255))


class SymptomLog(TimestampMixin, Base):
    __tablename__ = "symptom_logs"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    symptom: Mapped[str] = mapped_column(String(120))
    severity: Mapped[int]  # 1 (mild) - 5 (severe)
    started_on: Mapped[date] = mapped_column(Date)
    ended_on: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)
    logged_by: Mapped[str] = mapped_column(String(80))


class FamilyHistory(TimestampMixin, Base):
    __tablename__ = "family_history"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    relation: Mapped[str] = mapped_column(String(40))  # mother, father, grandparent, sibling...
    condition: Mapped[str] = mapped_column(String(40))  # see services.schedules.FAMILY_CONDITIONS
    age_at_diagnosis: Mapped[int | None]
    notes: Mapped[str | None] = mapped_column(String(255))


class CycleEntry(TimestampMixin, Base):
    """A menstrual period. Private to the person unless share_cycle_with_guardians is on."""

    __tablename__ = "cycle_entries"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    start_on: Mapped[date] = mapped_column(Date)
    end_on: Mapped[date | None] = mapped_column(Date)
    flow: Mapped[str | None] = mapped_column(String(10))  # light | medium | heavy
    symptoms: Mapped[list[str]] = mapped_column(JSON, default=list)  # cramps, headache, ...
    notes: Mapped[str | None] = mapped_column(String(255))


class MoodEntry(TimestampMixin, Base):
    """Daily wellbeing check-in. Private to the person unless share_mood_with_guardians is on."""

    __tablename__ = "mood_entries"
    __table_args__ = (UniqueConstraint("profile_id", "logged_on"),)

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    logged_on: Mapped[date] = mapped_column(Date)
    mood: Mapped[int]  # 1 (very low) - 5 (great)
    sleep_hours: Mapped[float | None] = mapped_column(Float)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)  # school, friends, exams, ...
    note: Mapped[str | None] = mapped_column(Text)


# ---------------------------------------------------------------- learning


class ContentModule(TimestampMixin, Base):
    __tablename__ = "content_modules"

    slug: Mapped[str] = mapped_column(String(80), unique=True)
    title: Mapped[str] = mapped_column(String(200))
    topic: Mapped[str] = mapped_column(String(40))  # body | safety | puberty | hygiene | feelings | nutrition
    min_age: Mapped[int]
    max_age: Mapped[int | None]
    sex: Mapped[str | None] = mapped_column(String(10))  # None = everyone
    requires_milestone: Mapped[str | None] = mapped_column(String(40))
    body: Mapped[str] = mapped_column(Text)
    quiz: Mapped[list[dict]] = mapped_column(JSON, default=list)
    # read: text cards + quiz | pointsay: tap a picture, hear it (toddlers) | routine: steps with timers
    kind: Mapped[str] = mapped_column(String(20), default="read", server_default="read")
    activity: Mapped[list[dict]] = mapped_column(JSON, default=list, server_default="[]")


class ModuleProgress(TimestampMixin, Base):
    __tablename__ = "module_progress"
    __table_args__ = (UniqueConstraint("profile_id", "module_id"),)

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    module_id: Mapped[str] = mapped_column(ForeignKey("content_modules.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(20), default="started")  # started|completed
    score: Mapped[int | None]


class FileBlob(Base):
    """An uploaded file's bytes, when files are kept in the database (see services/storage.py)."""

    __tablename__ = "file_blobs"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)


class WordLearned(TimestampMixin, Base):
    """An English word the child marked as learned (word of the day / word games)."""

    __tablename__ = "words_learned"
    __table_args__ = (UniqueConstraint("profile_id", "word"),)

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    word: Mapped[str] = mapped_column(String(40))
    learned_on: Mapped[date] = mapped_column(Date)


# ---------------------------------------------------------------- AI


class Conversation(TimestampMixin, Base):
    """Chats are private to whoever started them. Guardians never see a child's own chats."""

    __tablename__ = "conversations"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    # Set for guardian/adult chats; NULL means the child's own conversation.
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    persona: Mapped[str] = mapped_column(String(20))  # child | guardian | adult
    title: Mapped[str] = mapped_column(String(200), default="New chat")

    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan", order_by="ChatMessage.created_at"
    )


class ChatMessage(TimestampMixin, Base):
    __tablename__ = "chat_messages"

    conversation_id: Mapped[str] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(10))  # user | assistant
    content: Mapped[str] = mapped_column(Text)

    conversation: Mapped[Conversation] = relationship(back_populates="messages")


class SafetyEvent(TimestampMixin, Base):
    """Raised when a child's message suggests harm. Visible only to the child, never guardians."""

    __tablename__ = "safety_events"

    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    conversation_id: Mapped[str] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"))
    category: Mapped[str] = mapped_column(String(40))


# ---------------------------------------------------------------- system


class Notification(TimestampMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (UniqueConstraint("recipient", "dedupe_key"),)

    recipient: Mapped[str] = mapped_column(String(80), index=True)  # Actor.key, e.g. "user:<id>"
    profile_id: Mapped[str] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30))
    message: Mapped[str] = mapped_column(String(500))
    dedupe_key: Mapped[str] = mapped_column(String(120))
    read: Mapped[bool] = mapped_column(Boolean, default=False)


class AuditLog(TimestampMixin, Base):
    __tablename__ = "audit_log"

    actor: Mapped[str] = mapped_column(String(80))
    profile_id: Mapped[str] = mapped_column(String(32), index=True)
    action: Mapped[str] = mapped_column(String(80))
