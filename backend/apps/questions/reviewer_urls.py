from django.urls import path
from .reviewer_views import (
    ReviewerAddCommentView,
    ReviewerApproveView,
    ReviewerDashboardView,
    ReviewerHistoryView,
    ReviewerMyReviewsView,
    ReviewerPendingListView,
    ReviewerQuestionDetailView,
    ReviewerQueueView,
    ReviewerReturnView,
)

urlpatterns = [
    path("dashboard/", ReviewerDashboardView.as_view(), name="reviewer-dashboard"),
    path("pending-reviews/", ReviewerPendingListView.as_view(), name="reviewer-pending-reviews"),
    path("my-reviews/", ReviewerMyReviewsView.as_view(), name="reviewer-my-reviews"),
    path("reviews/<uuid:question_id>/", ReviewerQuestionDetailView.as_view(), name="reviewer-question-detail"),
    path("reviews/<uuid:question_id>/comments/", ReviewerAddCommentView.as_view(), name="reviewer-add-comment"),
    path("reviews/<uuid:question_id>/approve/", ReviewerApproveView.as_view(), name="reviewer-approve"),
    path("reviews/<uuid:question_id>/return/", ReviewerReturnView.as_view(), name="reviewer-return"),
    path("history/", ReviewerHistoryView.as_view(), name="reviewer-history"),
    path("queue/", ReviewerQueueView.as_view(), name="reviewer-queue"),
]
