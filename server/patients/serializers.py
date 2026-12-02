from rest_framework import serializers
from .models import Patient


class PatientMedicalSerializer(serializers.ModelSerializer):
    """Full patient serializer for doctors and administrators."""

    full_name = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = [
            'id',
            'file_number',
            'user',
            'first_name',
            'last_name',
            'full_name',
            'date_of_birth',
            'gender',
            'national_id',
            'phone',
            'email',
            'address',
            'blood_group',
            'emergency_contact_name',
            'emergency_contact_phone',
            'medical_history',
            'allergies',
            'current_treatments',
            'insurance_provider',
            'insurance_number',
            'gdpr_consent',
            'gdpr_consent_date',
            'is_archived',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['file_number', 'gdpr_consent_date', 'created_at', 'updated_at']

    def get_full_name(self, obj) -> str:
        return f'{obj.first_name} {obj.last_name}'.strip()


class PatientAdminSerializer(serializers.ModelSerializer):
    """Administrative serializer for secretaries (hides confidential clinical notes)."""

    full_name = serializers.SerializerMethodField()

    class Meta:
        model = Patient
        fields = [
            'id',
            'file_number',
            'user',
            'first_name',
            'last_name',
            'full_name',
            'date_of_birth',
            'gender',
            'national_id',
            'phone',
            'email',
            'address',
            'blood_group',
            'emergency_contact_name',
            'emergency_contact_phone',
            'insurance_provider',
            'insurance_number',
            'gdpr_consent',
            'gdpr_consent_date',
            'is_archived',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['file_number', 'gdpr_consent_date', 'created_at', 'updated_at']

    def get_full_name(self, obj) -> str:
        return f'{obj.first_name} {obj.last_name}'.strip()
