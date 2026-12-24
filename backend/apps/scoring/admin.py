from django.contrib import admin
from .models import (
    AggregatedPerformance,
    CalculationVersion,
    DerivedFeature,
    DiagnosticConfigurationVersion,
    DiagnosticExecution,
    DiagnosticFinding,
    FeatureCalculation,
    ItemResult,
    ScoringCalculation,
)

admin.site.register(CalculationVersion)
admin.site.register(ScoringCalculation)
admin.site.register(ItemResult)
admin.site.register(AggregatedPerformance)
admin.site.register(FeatureCalculation)
admin.site.register(DerivedFeature)
admin.site.register(DiagnosticConfigurationVersion)
admin.site.register(DiagnosticExecution)
admin.site.register(DiagnosticFinding)
