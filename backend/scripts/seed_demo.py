"""Fills the four demo accounts (…preview@example.com) with made-up health data for presenting the app.

    .venv\\Scripts\\python -m scripts.seed_demo

Only touches profiles belonging to the demo accounts. Each section is filled only while it's empty, so running it again
adds nothing twice. Everything here is fictional.
"""

import io
import random
from datetime import date, datetime, time, timedelta, timezone

from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import func, select

from app import models as m
from app.database import SessionLocal
from app.security import add_years, age_on
from app.services import storage
from app.services.english import BY_WORD
from app.services.jobs import process_profile
from app.services.modules import unlocked_modules
from app.services.schedules import sync_screening_appointments

TODAY = date.today()
rnd = random.Random(42)
D = lambda days: TODAY - timedelta(days=days)  # noqa: E731
IST = timezone(timedelta(hours=5, minutes=30))


def at(d: date, hh=9, mm=0) -> datetime:
    return datetime.combine(d, time(hh, mm), IST)


def report_image(title: str, name: str, age_sex: str, when: date, rows: list[tuple]) -> bytes:
    img = Image.new("RGB", (1000, 170 + 50 * (len(rows) + 1) + 80), "white")
    d = ImageDraw.Draw(img)
    try:
        font, bold = ImageFont.truetype("arial.ttf", 22), ImageFont.truetype("arialbd.ttf", 26)
    except OSError:
        font = bold = ImageFont.load_default()
    d.text((40, 30), "CITY CARE DIAGNOSTICS, BENGALURU", font=bold, fill="black")
    d.text((40, 70), f"Patient: {name}   Age/Sex: {age_sex}   Report Date: {when:%d/%m/%Y}", font=font, fill="black")
    d.text((40, 120), title, font=bold, fill="black")
    for i, row in enumerate([("Test", "Result", "Unit", "Reference Range"), *rows]):
        for x, cell in zip((40, 400, 560, 760), row):
            d.text((x, 170 + i * 50), str(cell), font=bold if i == 0 else font, fill="black")
    d.text((40, img.height - 60), "SAMPLE REPORT FOR DEMONSTRATION. Not a real patient.", font=font, fill="#555")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def rx_image(doctor: str, name: str, when: date, lines: list[str]) -> bytes:
    img = Image.new("RGB", (900, 220 + 50 * len(lines)), "white")
    d = ImageDraw.Draw(img)
    try:
        font, bold = ImageFont.truetype("arial.ttf", 24), ImageFont.truetype("arialbd.ttf", 28)
    except OSError:
        font = bold = ImageFont.load_default()
    d.text((40, 30), doctor, font=bold, fill="black")
    d.text((40, 75), f"Patient: {name}      Date: {when:%d/%m/%Y}", font=font, fill="black")
    d.text((40, 125), "Rx", font=bold, fill="black")
    for i, line in enumerate(lines):
        d.text((60, 175 + i * 50), line, font=font, fill="black")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


class Seeder:
    def __init__(self, db, profile: m.Profile, author: str):
        self.db, self.p, self.by = db, profile, author

    def empty(self, model) -> bool:
        return not self.db.scalar(select(func.count()).select_from(model).where(model.profile_id == self.p.id))

    def records(self, rows):
        if self.empty(m.MedicalRecord):
            for kind, title, started, ended, severity, notes in rows:
                self.db.add(m.MedicalRecord(profile_id=self.p.id, kind=kind, title=title, started_on=started, ended_on=ended, severity=severity, notes=notes, created_by=self.by))

    def family(self, rows):
        if self.empty(m.FamilyHistory):
            for relation, condition, age in rows:
                self.db.add(m.FamilyHistory(profile_id=self.p.id, relation=relation, condition=condition, age_at_diagnosis=age))

    def providers(self, rows):
        if self.empty(m.CareProvider):
            for name, spec, clinic, phone in rows:
                self.db.add(m.CareProvider(profile_id=self.p.id, name=name, specialty=spec, clinic=clinic, phone=phone, address="Indiranagar, Bengaluru"))

    def labs(self, series):
        """series: {test: (unit, low, high, [(days_ago, value), ...])}"""
        if self.empty(m.LabResult):
            for test, (unit, lo, hi, points) in series.items():
                for ago, value in points:
                    self.db.add(m.LabResult(profile_id=self.p.id, test_name=test, value=value, unit=unit, ref_low=lo, ref_high=hi, taken_on=D(ago), confirmed=True))

    def document(self, kind, title, when, data, filename) -> m.Document | None:
        if self.db.scalar(select(m.Document.id).where(m.Document.profile_id == self.p.id, m.Document.title == title)):
            return None
        doc = m.Document(profile_id=self.p.id, kind=kind, title=title, filename=filename, content_type="image/png",
                         storage_key=storage.save(self.p.id, data, ".png"), document_date=when, extraction_status="done", uploaded_by=self.by)
        self.db.add(doc)
        self.db.flush()
        return doc

    def prescription(self, doctor, diagnosis, when, meds, doc=None, start_doses=True):
        if self.db.scalar(select(m.Prescription.id).where(m.Prescription.profile_id == self.p.id, m.Prescription.diagnosis == diagnosis)):
            return
        rx = m.Prescription(profile_id=self.p.id, doctor_name=doctor, prescribed_on=when, diagnosis=diagnosis, document_id=doc.id if doc else None,
                            medications=[{"name": n, "dose": dose, "frequency": f, "days": days} for n, dose, f, days, _ in meds])
        self.db.add(rx)
        self.db.flush()
        if start_doses:
            for name, dose, _, days, times in meds:
                self.medicine(name, dose, times, when, when + timedelta(days=days - 1) if days else None, rx.id)

    def medicine(self, name, dose, times, start, end=None, rx_id=None, instructions=None):
        if self.db.scalar(select(m.Medication.id).where(m.Medication.profile_id == self.p.id, m.Medication.name == name)):
            return
        med = m.Medication(profile_id=self.p.id, name=name, dose=dose, times=times, start_on=start, end_on=end, prescription_id=rx_id, instructions=instructions)
        self.db.add(med)
        self.db.flush()
        # Most doses taken, a few missed: the adherence chart has something to show.
        day = max(start, D(21))
        while day < TODAY and (end is None or day <= end):
            for slot in times:
                if rnd.random() < 0.9:
                    self.db.add(m.DoseLog(medication_id=med.id, scheduled_on=day, slot=slot, status="taken", logged_by=self.by))
            day += timedelta(days=1)

    def vitals(self, rows):
        if self.empty(m.VitalReading):
            for kind, ago, v, v2, notes in rows:
                self.db.add(m.VitalReading(profile_id=self.p.id, kind=kind, value=v, value2=v2, measured_at=at(D(ago), 8, 30), notes=notes))

    def growth(self, rows):
        if self.empty(m.GrowthEntry):
            for ago, h, w in rows:
                self.db.add(m.GrowthEntry(profile_id=self.p.id, measured_on=D(ago), height_cm=h, weight_kg=w))

    def symptoms(self, rows):
        if self.empty(m.SymptomLog):
            for symptom, sev, started, ended, notes in rows:
                self.db.add(m.SymptomLog(profile_id=self.p.id, symptom=symptom, severity=sev, started_on=started, ended_on=ended, notes=notes, logged_by=self.by))

    def puberty(self, rows):
        if self.empty(m.PubertyEvent):
            for milestone, when in rows:
                self.db.add(m.PubertyEvent(profile_id=self.p.id, milestone=milestone, occurred_on=when, entered_by=self.by))

    def cycles(self, starts, length=5):
        if self.empty(m.CycleEntry):
            for i, s in enumerate(starts):
                self.db.add(m.CycleEntry(profile_id=self.p.id, start_on=s, end_on=s + timedelta(days=length - 1), flow=["medium", "heavy", "light"][i % 3],
                                         symptoms=[["cramps"], ["cramps", "tiredness"], ["headache"]][i % 3]))

    def moods(self, days=18, low_days=()):
        have = set(self.db.scalars(select(m.MoodEntry.logged_on).where(m.MoodEntry.profile_id == self.p.id)))
        for ago in range(days, 0, -1):
            d = D(ago)
            if d in have or rnd.random() < 0.2:
                continue
            mood = 2 if ago in low_days else rnd.choice([3, 4, 4, 5])
            self.db.add(m.MoodEntry(profile_id=self.p.id, logged_on=d, mood=mood, sleep_hours=rnd.choice([7, 7.5, 8, 8.5, 6.5]),
                                    tags=rnd.choice([["school"], ["friends"], ["exams"], ["sports"], ["family"], []])))

    def appointments(self, rows):
        for kind, title, when, status, rec, notes in rows:
            if not self.db.scalar(select(m.Appointment.id).where(m.Appointment.profile_id == self.p.id, m.Appointment.title == title)):
                self.db.add(m.Appointment(profile_id=self.p.id, kind=kind, title=title, due_on=when, status=status, recurrence_months=rec, notes=notes))

    def screenings_done(self, keep_one_due=False):
        """Routine check-ups that were already overdue: done on their date (the next round is then scheduled)."""
        rows = self.db.scalars(select(m.Appointment).where(m.Appointment.profile_id == self.p.id, m.Appointment.status == "upcoming", m.Appointment.due_on < TODAY).order_by(m.Appointment.due_on)).all()
        for a in rows[: len(rows) - 1] if keep_one_due else rows:
            a.status = "done"
        self.db.flush()
        sync_screening_appointments(self.db, self.p)

    def vaccines_given(self, leave_due: str | None = None):
        for v in self.db.scalars(select(m.Vaccination).where(m.Vaccination.profile_id == self.p.id, m.Vaccination.given_on.is_(None), m.Vaccination.due_on < TODAY)):
            if leave_due and v.vaccine.startswith(leave_due) and v.due_on > D(60):
                continue
            v.given_on = v.due_on + timedelta(days=rnd.choice([0, 1, 3, 6]))
            v.done_before_joining = False

    def learning(self, done=2, words=8):
        mine = set(self.db.scalars(select(m.ModuleProgress.module_id).where(m.ModuleProgress.profile_id == self.p.id)))
        for mod in [x for x in unlocked_modules(self.db, self.p) if x.id not in mine][:done]:
            self.db.add(m.ModuleProgress(profile_id=self.p.id, module_id=mod.id, status="completed", score=rnd.choice([2, 3, 3])))
        known = set(self.db.scalars(select(m.WordLearned.word).where(m.WordLearned.profile_id == self.p.id)))
        for i, w in enumerate([w for w in BY_WORD if w not in known][:words]):
            self.db.add(m.WordLearned(profile_id=self.p.id, word=w, learned_on=D(words - i)))

    def contacts(self, rows):
        if not self.p.emergency_contacts:
            self.p.emergency_contacts = [{"name": n, "phone": ph, "relation": r} for n, ph, r in rows]


def main():
    with SessionLocal() as db:
        demo = {u.email.split("@")[0]: u for u in db.scalars(select(m.User).where(m.User.email.like("%preview@example.com")))}
        yash = demo["design.preview"]
        by = f"user:{yash.id}"
        kids = {p.display_name.split()[0]: p for p in db.scalars(select(m.Profile).join(m.Guardianship).where(m.Guardianship.guardian_user_id == yash.id))}
        me = db.scalar(select(m.Profile).where(m.Profile.owner_user_id == yash.id))
        people = {"Yash": me, **kids}
        assert all(people.get(n) for n in ("Yash", "Kavya", "Diya", "Arjun", "Ananya", "Meera", "Kabir")), sorted(people)
        family_contacts = [("Rohan Mittal", "+91 98450 12345", "parent"), ("Sunita Mittal (grandmother)", "+91 98861 54321", "grandparent")]
        kids_doctor = ("Dr. Meera Kulkarni", "Paediatrician", "Sunshine Children's Clinic", "+91 80 4123 4567")
        dentist = ("Dr. Farhan Ali", "Dentist", "SmileCare Dental", "+91 80 4555 1212")
        lab = ("City Care Diagnostics", "Laboratory", "City Care Diagnostics", "+91 80 4000 1111")

        # ---------------- Yash, 36 (the parent)
        s = Seeder(db, me, by)
        s.contacts([("Rohan Mittal", "+91 98450 12345", "brother"), ("Sunita Mittal", "+91 98861 54321", "mother")])
        s.records([
            ("allergy", "Sulfa drugs (sulfonamides)", date(2015, 3, 1), None, "moderate", "Rash and itching after co-trimoxazole."),
            ("condition", "High cholesterol", date(2025, 5, 20), None, "mild", "On atorvastatin since May 2025, plus diet changes."),
            ("illness", "Dengue fever", date(2024, 9, 2), date(2024, 9, 14), "moderate", "Platelets fell to 68,000; recovered fully at home."),
            ("surgery", "Appendix removed (appendectomy)", date(2012, 7, 18), date(2012, 7, 25), None, "Laparoscopic, Manipal Hospital."),
            ("injury", "Ankle sprain (badminton)", date(2026, 8, 3), date(2026, 8, 30), "mild", None),
        ])
        s.family([("father", "diabetes", 52), ("mother", "high_bp", 48), ("grandfather", "heart_disease", 61)])
        s.providers([("Dr. Arvind Rao", "General physician", "Healthwise Family Clinic", "+91 80 4222 3344"), dentist, lab])
        s.labs({
            "HbA1c": ("%", 4.0, 5.6, [(560, 5.5), (380, 5.8), (200, 5.9), (25, 6.1)]),
            "LDL cholesterol": ("mg/dL", 0, 100, [(560, 168), (380, 151), (200, 132), (25, 118)]),
            "Fasting blood sugar": ("mg/dL", 70, 100, [(380, 98), (200, 104), (25, 108)]),
            "Vitamin D": ("ng/mL", 30, 100, [(380, 14), (200, 24), (25, 33)]),
            "Haemoglobin": ("g/dL", 13.0, 17.0, [(380, 14.6), (25, 14.9)]),
            "TSH": ("mIU/L", 0.4, 4.0, [(380, 2.1), (25, 2.4)]),
        })
        rep = s.document("report", "Annual blood tests", D(25), report_image("LIPID PROFILE & DIABETES SCREEN", "Yash Mittal", "36 Y / M", D(25), [
            ("HbA1c", "6.1", "%", "4.0 - 5.6"), ("Fasting Blood Sugar", "108", "mg/dL", "70 - 100"), ("LDL Cholesterol", "118", "mg/dL", "< 100"),
            ("Vitamin D (25-OH)", "33", "ng/mL", "30 - 100"), ("Haemoglobin", "14.9", "g/dL", "13.0 - 17.0")]), "blood-tests.png")
        if rep:
            db.query(m.LabResult).filter(m.LabResult.profile_id == me.id, m.LabResult.taken_on == D(25)).update({"document_id": rep.id})
        s.medicine("Atorvastatin", "10 mg", ["21:00"], date(2025, 5, 20), instructions="At night")
        s.medicine("Vitamin D3", "2000 IU", ["08:00"], D(200), instructions="After breakfast")
        s.vitals([*(("blood_pressure", a, sy, di, None) for a, sy, di in [(180, 142, 92), (150, 138, 90), (120, 134, 88), (90, 132, 86), (60, 128, 84), (30, 126, 82), (7, 124, 80), (1, 122, 80)]),
                  *(("weight", a, w, None, None) for a, w in [(180, 84.5), (120, 83.0), (60, 81.4), (7, 79.8)]),
                  *(("sugar_fasting", a, v, None, None) for a, v in [(60, 106), (30, 104), (3, 101)]),
                  ("heart_rate", 7, 72, None, "Resting")])
        s.symptoms([("Headache", 2, D(12), D(11), "After a long screen day."), ("Lower back pain", 3, D(40), D(33), "Better with stretching.")])
        s.screenings_done()
        s.appointments([("checkup", "Physician review: sugar and cholesterol", D(-12), "upcoming", None, "Bring the November report."),
                        ("dental", "Dental cleaning", D(-34), "upcoming", 6, None), ("checkup", "Eye test", D(95), "done", None, "Glasses power unchanged.")])

        # ---------------- Kavya, 17
        s = Seeder(db, kids["Kavya"], by)
        s.contacts(family_contacts)
        s.records([("allergy", "Dust mites", date(2019, 4, 1), None, "mild", "Sneezing in the mornings."),
                   ("condition", "Iron-deficiency anaemia", D(220), None, "mild", "On iron tablets; improving."),
                   ("illness", "Typhoid fever", date(2023, 6, 10), date(2023, 6, 24), "moderate", "Treated with antibiotics.")])
        s.family([("father", "high_cholesterol", 35), ("grandfather", "diabetes", 52)])
        s.providers([kids_doctor, lab])
        s.labs({"Haemoglobin": ("g/dL", 12.0, 15.5, [(220, 10.1), (130, 10.8), (40, 11.9)]), "Serum ferritin": ("ng/mL", 15, 150, [(220, 8), (130, 14), (40, 22)])})
        s.document("report", "CBC follow-up", D(40), report_image("COMPLETE BLOOD COUNT (CBC)", "Kavya Mittal", "17 Y / F", D(40), [
            ("Haemoglobin", "11.9", "g/dL", "12.0 - 15.5"), ("Serum Ferritin", "22", "ng/mL", "15 - 150"), ("MCV", "79", "fL", "80 - 96")]), "cbc.png")
        s.medicine("Ferrous ascorbate + folic acid", "1 tablet", ["14:00"], D(220), instructions="After lunch, with lemon water")
        s.growth([(1460, 152.0, 41.0), (1095, 157.5, 46.5), (730, 160.0, 49.0), (365, 161.0, 51.5), (30, 161.5, 52.0)])
        s.puberty([("onset", date(2019, 11, 1)), ("first_period", date(2020, 8, 14)), ("growth_spurt", date(2020, 2, 1))])
        s.cycles([D(d) for d in (140, 112, 84, 57, 29, 2)])
        s.moods(low_days=(9, 8))
        s.vitals([("weight", 30, 52.0, None, None), ("blood_pressure", 30, 108, 70, None)])
        s.vaccines_given()
        s.screenings_done()

        # ---------------- Diya, 15
        s = Seeder(db, kids["Diya"], by)
        s.contacts(family_contacts)
        s.records([("allergy", "Penicillin", date(2017, 2, 10), None, "severe", "Hives and swelling after amoxicillin."),
                   ("condition", "Asthma (mild, exercise-triggered)", date(2018, 6, 1), None, "mild", "Uses an inhaler before sports."),
                   ("injury", "Wrist sprain (basketball)", D(70), D(50), "mild", None)])
        s.family([("father", "high_cholesterol", 35), ("grandmother", "asthma", 30)])
        s.providers([kids_doctor, ("Dr. Neha Shetty", "Pulmonologist", "Breathe Easy Clinic", "+91 80 4333 8899")])
        s.labs({"Vitamin D": ("ng/mL", 30, 100, [(300, 17), (60, 26)]), "Haemoglobin": ("g/dL", 12.0, 15.5, [(300, 12.6), (60, 12.9)]), "IgE (total)": ("IU/mL", 0, 100, [(300, 240)])})
        s.medicine("Salbutamol inhaler", "2 puffs", [], date(2018, 6, 1), instructions="Before sports or when wheezy")
        s.medicine("Montelukast", "5 mg", ["21:00"], D(120), instructions="At night")
        s.growth([(1095, 146.0, 37.0), (730, 152.0, 42.0), (365, 156.0, 46.0), (35, 158.0, 48.5)])
        s.puberty([("onset", date(2022, 3, 1)), ("first_period", date(2023, 1, 20))])
        s.cycles([D(d) for d in (150, 118, 88, 59, 31, 3)], length=4)
        s.moods(low_days=(4,))
        s.symptoms([("Wheezing", 2, D(20), D(19), "After football practice; settled with inhaler.")])
        s.vitals([("spo2", 20, 97, None, "After wheezing"), ("weight", 35, 48.5, None, None)])
        s.vaccines_given()
        s.screenings_done()
        s.appointments([("specialist", "Asthma review with Dr. Shetty", D(-20), "upcoming", 6, None)])

        # ---------------- Arjun, 10
        s = Seeder(db, kids["Arjun"], by)
        s.contacts(family_contacts)
        s.records([("allergy", "Peanuts", date(2019, 5, 1), None, "severe", "Carries an anti-allergy plan at school."),
                   ("illness", "Ear infection (left ear)", D(4), None, "moderate", "Started with fever and ear pain."),
                   ("injury", "Broken arm (fell from cycle)", date(2023, 10, 2), date(2023, 11, 20), "moderate", "Plaster for 6 weeks.")])
        s.family([("father", "high_cholesterol", 35)])
        s.providers([kids_doctor, dentist])
        s.labs({"Haemoglobin": ("g/dL", 11.5, 15.5, [(400, 12.4), (4, 12.1)]), "Total WBC count": ("cells/cumm", 4000, 11000, [(400, 7600), (4, 13200)]),
                "Platelet count": ("lakhs/cumm", 1.5, 4.5, [(4, 3.1)])})
        doc = s.document("prescription", "Ear infection prescription", D(4), rx_image("Dr. Meera Kulkarni, MD (Paediatrics)", "Arjun Mittal", D(4), [
            "1. Syp Azithromycin 200mg/5ml   5 ml   1-0-0   x 5 days", "2. Syp Paracetamol 250mg/5ml   7.5 ml   SOS (fever > 100F)", "3. Ear drops: none; keep ear dry"]), "rx.png")
        s.prescription("Dr. Meera Kulkarni", "Acute otitis media (ear infection)", D(4), [
            ("Azithromycin syrup", "5 ml", "1-0-0", 5, ["08:00"]), ("Paracetamol syrup", "7.5 ml", "SOS", None, [])], doc)
        s.growth([(1460, 112.0, 18.5), (1095, 119.0, 21.0), (730, 126.0, 24.0), (365, 132.0, 27.5), (20, 137.0, 30.5)])
        s.symptoms([("Ear pain", 3, D(5), None, "Worse at night."), ("Fever", 3, D(5), D(2), "Up to 101°F.")])
        s.vitals([("temperature", 5, 38.4, None, "Evening"), ("temperature", 4, 38.1, None, None), ("temperature", 3, 37.6, None, None), ("temperature", 2, 37.0, None, "No fever")])
        s.vaccines_given()
        s.screenings_done()
        s.appointments([("checkup", "Ear check after antibiotics", D(-3), "upcoming", None, "Dr. Kulkarni asked to see him after the course.")])
        s.moods()
        s.learning(done=3, words=10)

        # ---------------- Ananya, 7 (Rohan is her guardian too)
        s = Seeder(db, kids["Ananya"], by)
        s.contacts(family_contacts)
        s.records([("allergy", "Egg (mild)", date(2021, 1, 1), None, "mild", "Hives around the mouth; baked egg is fine."),
                   ("illness", "Chickenpox", date(2024, 2, 5), date(2024, 2, 16), "mild", None)])
        s.providers([kids_doctor])
        s.labs({"Haemoglobin": ("g/dL", 11.5, 15.5, [(200, 11.1), (30, 11.8)])})
        s.growth([(1095, 96.0, 14.0), (730, 104.0, 16.5), (365, 112.0, 19.0), (30, 118.5, 21.5)])
        s.vaccines_given(leave_due="Typhoid")
        s.screenings_done()
        s.moods()
        s.learning(done=2, words=8)

        # ---------------- Meera, 4
        s = Seeder(db, kids["Meera"], by)
        s.contacts(family_contacts)
        s.records([("illness", "Hand, foot and mouth disease", date(2025, 7, 10), date(2025, 7, 18), "mild", None)])
        s.providers([kids_doctor])
        s.medicine("Multivitamin syrup", "5 ml", ["08:00"], D(60), instructions="After breakfast")
        s.growth([(1095, 75.0, 9.6), (730, 86.0, 12.0), (365, 95.0, 14.0), (25, 101.5, 15.8)])
        s.vaccines_given()
        s.screenings_done()
        s.moods()
        s.learning(done=2, words=6)

        # ---------------- Kabir, 2
        s = Seeder(db, kids["Kabir"], by)
        s.contacts(family_contacts)
        s.records([("allergy", "Cow's milk protein (outgrown)", date(2024, 12, 1), date(2025, 12, 1), "mild", None),
                   ("illness", "Bronchiolitis", date(2025, 1, 12), date(2025, 1, 24), "moderate", "Two nights of nebulisation.")])
        s.providers([kids_doctor])
        s.medicine("Vitamin D3 drops", "400 IU", ["09:00"], add_years(kids["Kabir"].dob, 0))
        s.growth([(720, 50.0, 3.3), (630, 57.5, 5.2), (540, 63.0, 6.6), (450, 67.5, 7.8), (360, 72.0, 8.9), (180, 79.0, 10.4), (30, 86.0, 12.1)])
        s.vaccines_given(leave_due="MMR")
        s.screenings_done(keep_one_due=True)
        s.learning(done=1, words=4)

        db.commit()
        for p in people.values():
            db.refresh(p)
            process_profile(db, p, TODAY)  # reminders for the home page
        db.commit()
        for name, p in people.items():
            n = {M.__name__: db.scalar(select(func.count()).select_from(M).where(M.profile_id == p.id)) for M in (m.MedicalRecord, m.LabResult, m.Medication, m.VitalReading, m.GrowthEntry, m.Document)}
            print(f"{name:7} {age_on(p.dob):>2}y  " + "  ".join(f"{k}={v}" for k, v in n.items()))


if __name__ == "__main__":
    main()
