"""Validated RDI-FMT-20 intake records."""
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


MEDICAL_OPTIONS = {
    'respiratory': {'Asthma', 'TB'},
    'blood': {'Anaemia', 'Transfusions', 'Bleeding issues'},
    'endocrine': {'Diabetes', 'Thyroid'},
    'allergies': {'Medicines', 'Metals'},
    'tobacco': set(),
    'neurological': {'Stroke', 'Epilepsy', 'Mental health'},
    'kidney': set(),
    'digestive': {'Jaundice', 'Hepatitis', 'Acid reflux'},
    'heart': {'Blood pressure (BP)', 'Heart attack', 'Angioplasty', 'Rheumatic heart disease',
              'CABG', 'Artificial heart valve', 'Congenital heart disease', 'Pacemaker'},
    'other': set(),
}
FORM_NUMBER = 'RDI-FMT-20'
FORM_REVISION = '1.0'
CONSENT_TEXT = 'To the best of my knowledge, the questions have been accurately answered.'

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
RequiredText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
DetailText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
Contact = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=25)]
Coordinate = Annotated[int, Field(strict=True, ge=0, le=1000)]
Stroke = Annotated[list[tuple[Coordinate, Coordinate]], Field(min_length=1, max_length=400)]
Signature = Annotated[list[Stroke], Field(min_length=1, max_length=40)]
Referral = Literal['News print', 'AI (ChatGPT, Gemini, etc.)', 'Rajan Dental website', 'Social media',
                   'Google', 'Building signage', 'Camp', 'Reference / Other']


class ConditionSelection(BaseModel):
    model_config = ConfigDict(extra='forbid')
    options: list[ShortText] = Field(default_factory=list, max_length=12)
    other: DetailText = ''


class MedicalHistory(BaseModel):
    model_config = ConfigDict(extra='forbid')
    medical_history: bool | None = None
    conditions: dict[str, ConditionSelection] = Field(default_factory=dict, max_length=10)
    medications: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ''

    @model_validator(mode='after')
    def validate_medical_history(self):
        if self.conditions and self.medical_history is not True:
            raise ValueError('Select Yes when recording a medical history')
        for key, selection in self.conditions.items():
            if key not in MEDICAL_OPTIONS or not set(selection.options) <= MEDICAL_OPTIONS[key]:
                raise ValueError('Invalid medical history option')
            if len(selection.options) != len(set(selection.options)):
                raise ValueError('Duplicate medical history option')
            if key == 'other' and not selection.other:
                raise ValueError('Enter details for other medical history')
        return self


class PatientMedicalHistoryEdit(MedicalHistory):
    expected_version: int = Field(ge=0)
    registration_ids: list[Annotated[int, Field(gt=0)]]


class RegistrationIntake(MedicalHistory):
    model_config = ConfigDict(extra='forbid')
    title: Literal['', 'Dr', 'Mr', 'Mrs', 'Miss', 'Master', 'Baby'] = ''
    doctor_id: int | None = Field(default=None, gt=0)
    gender: Literal['Male', 'Female']
    nationality: ShortText = ''
    address: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    area: RequiredText
    city: ShortText = ''
    pin_code: Annotated[str, StringConstraints(strip_whitespace=True, max_length=15)] = ''
    emergency_name: RequiredText
    emergency_phone: Contact
    dental_complaint: DetailText = ''
    dental_fear: bool | None = None
    referrals: list[Referral] = Field(default_factory=list, max_length=8)
    referral_details: DetailText = ''
    corporate_referrals: list[Literal['SHAR', 'TVS', 'WABCO']] = Field(default_factory=list, max_length=3)
    consent_date: date | None = None
    patient_signature: Signature | None = None
    staff_signature: Signature | None = None

    @model_validator(mode='after')
    def validate_intake(self):
        if (self.patient_signature or self.staff_signature) and self.consent_date is None:
            raise ValueError('Enter the consent date when a signature is provided')
        return self
