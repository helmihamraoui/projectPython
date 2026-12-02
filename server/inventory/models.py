from django.conf import settings
from django.db import models


class SupplyItem(models.Model):
    """Médicament ou fourniture médicale en stock."""

    class Category(models.TextChoices):
        MEDICATION = 'MEDICATION', 'Médicament'
        CONSUMABLE = 'CONSUMABLE', 'Consommable médical'
        EQUIPMENT = 'EQUIPMENT', 'Équipement'

    name = models.CharField(max_length=200)
    sku = models.CharField(max_length=60, unique=True)
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.MEDICATION)
    unit = models.CharField(max_length=40, default='boîte')
    quantity = models.IntegerField(default=0)
    reorder_threshold = models.PositiveIntegerField(default=10)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    expiry_date = models.DateField(null=True, blank=True)
    supplier = models.CharField(max_length=150, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['name']

    @property
    def is_low_stock(self) -> bool:
        return self.quantity <= self.reorder_threshold

    def __str__(self) -> str:
        return f'{self.name} ({self.quantity} {self.unit})'


class StockMovement(models.Model):
    """Journal des entrées/sorties de stock."""

    class MovementType(models.TextChoices):
        IN = 'IN', 'Entrée'
        OUT = 'OUT', 'Sortie'
        ADJUSTMENT = 'ADJUSTMENT', 'Ajustement'

    item = models.ForeignKey(SupplyItem, on_delete=models.CASCADE, related_name='movements')
    movement_type = models.CharField(max_length=15, choices=MovementType.choices)
    quantity = models.IntegerField()
    reason = models.CharField(max_length=255, blank=True)
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self) -> str:
        return f'{self.movement_type} {self.quantity}x {self.item.name}'
