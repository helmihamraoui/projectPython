from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import StockMovementViewSet, SupplyItemViewSet

router = DefaultRouter()
router.register('items', SupplyItemViewSet, basename='supply-item')
router.register('movements', StockMovementViewSet, basename='stock-movement')

urlpatterns = [
    path('', include(router.urls)),
]
