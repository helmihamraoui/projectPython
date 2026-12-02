from django.contrib import admin
from .models import StockMovement, SupplyItem


@admin.register(SupplyItem)
class SupplyItemAdmin(admin.ModelAdmin):
    list_display = ('name', 'sku', 'category', 'quantity', 'reorder_threshold', 'expiry_date', 'is_active')
    list_filter = ('category', 'is_active')
    search_fields = ('name', 'sku', 'supplier')


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ('item', 'movement_type', 'quantity', 'reason', 'performed_by', 'created_at')
    list_filter = ('movement_type', 'created_at')
