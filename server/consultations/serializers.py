from django.db import transaction
from rest_framework import serializers

from .models import Consultation, Prescription, PrescriptionItem


class PrescriptionItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PrescriptionItem
        fields = [
            'id',
            'supply_item',
            'medication_name',
            'dosage',
            'frequency',
            'duration',
            'quantity',
            'instructions',
        ]


class PrescriptionSerializer(serializers.ModelSerializer):
    items = PrescriptionItemSerializer(many=True)
    patient_name = serializers.SerializerMethodField()
    doctor_name = serializers.SerializerMethodField()

    class Meta:
        model = Prescription
        fields = [
            'id',
            'prescription_number',
            'consultation',
            'patient_name',
            'doctor_name',
            'notes',
            'items',
            'issued_at',
        ]
        read_only_fields = ['prescription_number', 'issued_at']

    def get_patient_name(self, obj) -> str:
        p = obj.consultation.patient
        return f'{p.first_name} {p.last_name}'.strip()

    def get_doctor_name(self, obj) -> str:
        d = obj.consultation.doctor
        return d.get_full_name() or d.username

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop('items', [])
        prescription = Prescription.objects.create(**validated_data)
        for item_data in items_data:
            if not item_data.get('medication_name') and item_data.get('supply_item'):
                item_data['medication_name'] = item_data['supply_item'].name
            PrescriptionItem.objects.create(prescription=prescription, **item_data)
        return prescription

    @transaction.atomic
    def update(self, instance, validated_data):
        items_data = validated_data.pop('items', None)
        instance.notes = validated_data.get('notes', instance.notes)
        instance.save(update_fields=['notes'])
        if items_data is not None:
            instance.items.all().delete()
            for item_data in items_data:
                PrescriptionItem.objects.create(prescription=instance, **item_data)
        return instance


class ConsultationSerializer(serializers.ModelSerializer):
    patient_name = serializers.SerializerMethodField()
    doctor_name = serializers.SerializerMethodField()
    prescriptions = PrescriptionSerializer(many=True, read_only=True)
    invoice_id = serializers.IntegerField(source='invoice.id', read_only=True)
    invoice_number = serializers.CharField(source='invoice.invoice_number', read_only=True)

    class Meta:
        model = Consultation
        fields = [
            'id',
            'patient',
            'patient_name',
            'doctor',
            'doctor_name',
            'appointment',
            'consulted_at',
            'chief_complaint',
            'blood_pressure',
            'temperature_c',
            'weight_kg',
            'height_cm',
            'heart_rate',
            'clinical_exam',
            'diagnosis',
            'pathology_category',
            'medical_notes',
            'consultation_fee',
            'invoice_id',
            'invoice_number',
            'prescriptions',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']

    def get_patient_name(self, obj) -> str:
        return f'{obj.patient.first_name} {obj.patient.last_name}'.strip()

    def get_doctor_name(self, obj) -> str:
        return obj.doctor.get_full_name() or obj.doctor.username
