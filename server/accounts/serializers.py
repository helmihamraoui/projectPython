from django.contrib.auth.models import User
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import AuditLog, Role, UserProfile
from .utils import log_audit


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = [
            'role',
            'phone',
            'specialty',
            'license_number',
            'consultation_fee',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']


class UserSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=Role.choices, source='profile.role', required=False)
    phone = serializers.CharField(source='profile.phone', required=False, allow_blank=True)
    specialty = serializers.CharField(source='profile.specialty', required=False, allow_blank=True)
    license_number = serializers.CharField(source='profile.license_number', required=False, allow_blank=True)
    consultation_fee = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        source='profile.consultation_fee',
        required=False,
    )
    password = serializers.CharField(write_only=True, required=False, min_length=8)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'first_name',
            'last_name',
            'is_active',
            'password',
            'role',
            'phone',
            'specialty',
            'license_number',
            'consultation_fee',
        ]

    def create(self, validated_data):
        profile_data = validated_data.pop('profile', {})
        password = validated_data.pop('password', None)
        user = User(**validated_data)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save()

        profile, _ = UserProfile.objects.get_or_create(user=user)
        for attr, value in profile_data.items():
            setattr(profile, attr, value)
        profile.save()
        user.profile = profile
        return user

    def update(self, instance, validated_data):
        profile_data = validated_data.pop('profile', {})
        password = validated_data.pop('password', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()

        if profile_data:
            profile, _ = UserProfile.objects.get_or_create(user=instance)
            for attr, value in profile_data.items():
                setattr(profile, attr, value)
            profile.save()
            instance.profile = profile
        return instance


class DoctorSummarySerializer(serializers.ModelSerializer):
    specialty = serializers.CharField(source='profile.specialty', read_only=True)
    phone = serializers.CharField(source='profile.phone', read_only=True)
    consultation_fee = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        source='profile.consultation_fee',
        read_only=True,
    )
    full_name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'full_name', 'email', 'specialty', 'phone', 'consultation_fee']

    def get_full_name(self, obj) -> str:
        return obj.get_full_name() or obj.username


class PatientRegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)

    def validate_username(self, value):
        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("Ce nom d'utilisateur est déjà utilisé.")
        return value

    def create(self, validated_data):
        phone = validated_data.pop('phone', '')
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password'],
            first_name=validated_data['first_name'],
            last_name=validated_data['last_name'],
        )
        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.role = Role.PATIENT
        profile.phone = phone
        profile.save()
        user.profile = profile
        return user


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        profile, _ = UserProfile.objects.get_or_create(user=self.user)
        request = self.context.get('request')
        log_audit(
            request=request,
            action=AuditLog.Action.LOGIN,
            resource_type='Auth',
            resource_id=self.user.id,
            details={'username': self.user.username, 'role': profile.role},
            user=self.user,
        )
        data['user'] = UserSerializer(self.user).data
        return data


class AuditLogSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True, default='system')

    class Meta:
        model = AuditLog
        fields = ['id', 'user', 'username', 'action', 'resource_type', 'resource_id', 'ip_address', 'details', 'created_at']
