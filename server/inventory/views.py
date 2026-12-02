from datetime import timedelta
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import AuditLog
from accounts.permissions import IsClinicStaff
from accounts.utils import log_audit

from .models import StockMovement, SupplyItem
from .serializers import StockMovementSerializer, SupplyItemSerializer


class SupplyItemViewSet(viewsets.ModelViewSet):
    """Gestion des stocks de médicaments et fournitures médicales."""

    serializer_class = SupplyItemSerializer
    permission_classes = [IsClinicStaff]
    search_fields = ['name', 'sku', 'supplier']
    ordering_fields = ['name', 'quantity', 'expiry_date']

    def get_queryset(self):
        qs = SupplyItem.objects.filter(is_active=True)
        category = self.request.query_params.get('category')
        if category:
            qs = qs.filter(category=category)
        if self.request.query_params.get('low_stock') == 'true':
            qs = qs.filter(quantity__lte=F('reorder_threshold'))
        return qs

    @action(detail=False, methods=['get'], url_path='low-stock')
    def low_stock(self, request):
        items = self.get_queryset().filter(quantity__lte=F('reorder_threshold'))
        return Response(self.get_serializer(items, many=True).data)

    @action(detail=False, methods=['get'], url_path='expiring-soon')
    def expiring_soon(self, request):
        try:
            days = int(request.query_params.get('days', 30))
        except ValueError:
            days = 30
        cutoff = timezone.localdate() + timedelta(days=days)
        items = self.get_queryset().filter(expiry_date__isnull=False, expiry_date__lte=cutoff).order_by('expiry_date')
        return Response(self.get_serializer(items, many=True).data)

    @action(detail=True, methods=['post'], url_path='adjust-stock')
    @transaction.atomic
    def adjust_stock(self, request, pk=None):
        item = SupplyItem.objects.select_for_update().get(pk=pk)
        movement_type = request.data.get('movement_type', '').upper()
        reason = request.data.get('reason', '')
        try:
            qty = int(request.data.get('quantity', 0))
        except (TypeError, ValueError):
            return Response({'detail': 'Quantité invalide.'}, status=status.HTTP_400_BAD_REQUEST)

        if qty <= 0 and movement_type != StockMovement.MovementType.ADJUSTMENT:
            return Response({'detail': 'La quantité doit être positive.'}, status=status.HTTP_400_BAD_REQUEST)

        if movement_type == StockMovement.MovementType.IN:
            item.quantity += qty
        elif movement_type == StockMovement.MovementType.OUT:
            if item.quantity < qty:
                return Response({'detail': 'Stock insuffisant pour cette sortie.'}, status=status.HTTP_400_BAD_REQUEST)
            item.quantity -= qty
        elif movement_type == StockMovement.MovementType.ADJUSTMENT:
            if qty < 0:
                return Response({'detail': 'Le stock ajusté ne peut pas être négatif.'}, status=status.HTTP_400_BAD_REQUEST)
            item.quantity = qty
        else:
            return Response({'detail': 'Type de mouvement invalide (IN, OUT, ADJUSTMENT).'}, status=status.HTTP_400_BAD_REQUEST)

        item.save(update_fields=['quantity', 'updated_at'])
        movement = StockMovement.objects.create(
            item=item,
            movement_type=movement_type,
            quantity=qty,
            reason=reason,
            performed_by=request.user,
        )
        log_audit(
            request,
            AuditLog.Action.UPDATE,
            'SupplyItem',
            item.id,
            {'movement_type': movement_type, 'quantity': qty, 'new_stock': item.quantity},
        )
        return Response({
            'item': self.get_serializer(item).data,
            'movement': StockMovementSerializer(movement).data,
        })


class StockMovementViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = StockMovementSerializer
    permission_classes = [IsClinicStaff]

    def get_queryset(self):
        qs = StockMovement.objects.select_related('item', 'performed_by').all()
        item_id = self.request.query_params.get('item')
        if item_id:
            qs = qs.filter(item_id=item_id)
        return qs
