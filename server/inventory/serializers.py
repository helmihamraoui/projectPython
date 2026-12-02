from rest_framework import serializers
from .models import StockMovement, SupplyItem


class SupplyItemSerializer(serializers.ModelSerializer):
    is_low_stock = serializers.BooleanField(read_only=True)
    category_label = serializers.CharField(source='get_category_display', read_only=True)

    class Meta:
        model = SupplyItem
        fields = [
            'id',
            'name',
            'sku',
            'category',
            'category_label',
            'unit',
            'quantity',
            'reorder_threshold',
            'is_low_stock',
            'unit_price',
            'expiry_date',
            'supplier',
            'is_active',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['created_at', 'updated_at']


class StockMovementSerializer(serializers.ModelSerializer):
    item_name = serializers.CharField(source='item.name', read_only=True)
    performed_by_username = serializers.CharField(source='performed_by.username', read_only=True, default='')

    class Meta:
        model = StockMovement
        fields = [
            'id',
            'item',
            'item_name',
            'movement_type',
            'quantity',
            'reason',
            'performed_by_username',
            'created_at',
        ]
        read_only_fields = ['created_at', 'performed_by_username']
