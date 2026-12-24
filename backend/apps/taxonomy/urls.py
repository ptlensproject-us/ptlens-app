from django.urls import path
from .views import (
    TagDimensionDetailView,
    TagDimensionListCreateView,
    TagValueDetailView,
    TagValueExportView,
    TagValueImportView,
    TagValueListCreateView,
)

urlpatterns = [
    path("dimensions/", TagDimensionListCreateView.as_view(), name="taxonomy-dimensions-list"),
    path("dimensions/<uuid:pk>/", TagDimensionDetailView.as_view(), name="taxonomy-dimension-detail"),
    path("values/", TagValueListCreateView.as_view(), name="taxonomy-values-list"),
    path("values/<uuid:pk>/", TagValueDetailView.as_view(), name="taxonomy-value-detail"),
    path("values/export/", TagValueExportView.as_view(), name="taxonomy-values-export"),
    path("values/import/", TagValueImportView.as_view(), name="taxonomy-values-import"),
]
