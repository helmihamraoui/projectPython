from django.urls import path
from .views import DashboardSummaryView, PathologyAnalyticsView, RevenueAnalyticsView

urlpatterns = [
    path('dashboard/', DashboardSummaryView.as_view(), name='reports_dashboard'),
    path('pathologies/', PathologyAnalyticsView.as_view(), name='reports_pathologies'),
    path('revenue/', RevenueAnalyticsView.as_view(), name='reports_revenue'),
]
