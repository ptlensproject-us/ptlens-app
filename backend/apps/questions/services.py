import csv
import io
import uuid
from typing import Any

from django.db import transaction
from openpyxl import load_workbook

from apps.taxonomy.models import QuestionTagMapping, TagDimension, TagValue
from .models import (
    Question,
    QuestionOption,
    QuestionStatus,
    QuestionType,
    QuestionVersion,
)


def next_question_code() -> str:
    count = Question.objects.count() + 1
    while True:
        code = f"Q-{count:05d}"
        if not Question.objects.filter(question_code=code).exists():
            return code
        count += 1


def validate_version_for_review(version: QuestionVersion) -> list[str]:
    """Validate content completeness and required tag dimensions before REVIEW/APPROVE."""
    errors: list[str] = []
    if not version.stem.strip():
        errors.append("Question stem is required.")

    options = list(version.options.all())
    if len(options) < 2:
        errors.append("At least 2 answer options are required.")

    correct_count = sum(1 for o in options if o.is_correct)
    if version.question.question_type in (QuestionType.MCQ_SINGLE, QuestionType.TRUE_FALSE):
        if correct_count != 1:
            errors.append("Exactly 1 option must be marked as correct for single-answer questions.")
    elif correct_count < 1:
        errors.append("At least 1 option must be marked as correct.")

    required_dims = TagDimension.objects.filter(
        is_active=True, is_required_for_publish=True
    )
    assigned_dim_ids = set(
        version.tag_mappings.filter(tag_value__is_active=True).values_list(
            "tag_value__dimension_id", flat=True
        )
    )
    for dim in required_dims:
        if dim.id not in assigned_dim_ids:
            errors.append(f"Required tag dimension '{dim.name}' is missing.")

    return errors


def validate_tag_selection_modes(tag_value_ids: list[str]) -> list[str]:
    if not tag_value_ids:
        return []
    values = list(
        TagValue.objects.select_related("dimension").filter(id__in=tag_value_ids, is_active=True)
    )
    if len(values) != len(set(tag_value_ids)):
        return ["One or more tag values are invalid or inactive."]

    by_dim: dict[uuid.UUID, list[TagValue]] = {}
    for v in values:
        by_dim.setdefault(v.dimension_id, []).append(v)

    errors: list[str] = []
    for dim_vals in by_dim.values():
        dim = dim_vals[0].dimension
        if dim.selection_mode == TagDimension.SelectionMode.SINGLE and len(dim_vals) > 1:
            errors.append(f"Dimension '{dim.name}' allows only a single tag value.")
    return errors


def apply_options_and_tags(
    version: QuestionVersion,
    options_data: list[dict[str, Any]] | None,
    tag_value_ids: list[str] | None,
    actor=None,
) -> None:
    if options_data is not None:
        version.options.all().delete()
        for idx, opt in enumerate(options_data):
            QuestionOption.objects.create(
                question_version=version,
                option_key=str(opt["option_key"]).strip().upper(),
                option_text=str(opt["option_text"]).strip(),
                is_correct=bool(opt.get("is_correct", False)),
                display_order=opt.get("display_order", idx + 1),
            )
    if tag_value_ids is not None:
        version.tag_mappings.all().delete()
        for tv_id in dict.fromkeys(str(t) for t in tag_value_ids):
            QuestionTagMapping.objects.create(
                question_version=version,
                tag_value_id=tv_id,
                assigned_by=actor,
            )


def parse_import_file(uploaded_file) -> tuple[str, list[dict[str, Any]]]:
    """Parse CSV or XLSX question import file into normalized row dictionaries."""
    name = uploaded_file.name.lower()
    raw_bytes = uploaded_file.read()
    rows: list[dict[str, Any]] = []

    if name.endswith(".csv"):
        reader = csv.DictReader(io.StringIO(raw_bytes.decode("utf-8-sig")))
        for idx, row in enumerate(reader, start=2):
            cleaned = {str(k).strip().lower(): (v or "").strip() for k, v in row.items() if k}
            cleaned["_row"] = idx
            rows.append(cleaned)
        return "CSV", rows

    if name.endswith(".xlsx"):
        wb = load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
        ws = wb.active
        header_row = None
        for r_idx, values in enumerate(ws.iter_rows(values_only=True), start=1):
            if r_idx == 1:
                header_row = [str(c).strip().lower() if c is not None else "" for c in values]
                continue
            if not any(v is not None and str(v).strip() for v in values):
                continue
            row_dict = {
                header_row[c_idx]: ("" if v is None else str(v).strip())
                for c_idx, v in enumerate(values)
                if c_idx < len(header_row) and header_row[c_idx]
            }
            row_dict["_row"] = r_idx
            rows.append(row_dict)
        return "XLSX", rows

    raise ValueError("Unsupported file format. Upload a .csv or .xlsx file.")


def validate_import_rows(rows: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Validate every row, detect duplicates, and return (valid_rows, errors)."""
    existing_stems = set(
        s.strip().lower() for s in QuestionVersion.objects.values_list("stem", flat=True)
    )
    seen_stems: set[str] = set()
    valid_rows: list[dict[str, Any]] = []
    errors: list[dict[str, Any]] = []

    for row in rows:
        r_num = row.get("_row", 0)
        row_errors = []
        stem = row.get("stem", "").strip()
        q_type = (row.get("question_type") or "MCQ_SINGLE").strip().upper()
        correct_key = (row.get("correct_option") or "").strip().upper()

        if not stem:
            row_errors.append("stem is required.")
        elif stem.lower() in existing_stems or stem.lower() in seen_stems:
            row_errors.append("Duplicate question stem detected.")

        if q_type not in dict(QuestionType.choices):
            row_errors.append(f"Invalid question_type '{q_type}'.")

        options = []
        for key in ("a", "b", "c", "d"):
            text = row.get(f"option_{key}", "").strip()
            if text:
                options.append({
                    "option_key": key.upper(),
                    "option_text": text,
                    "is_correct": key.upper() in {k.strip() for k in correct_key.split(",") if k.strip()},
                })

        if len(options) < 2:
            row_errors.append("At least 2 options (option_a, option_b, ...) are required.")
        elif not any(o["is_correct"] for o in options):
            row_errors.append(f"correct_option '{correct_key}' does not match any provided option.")

        if row_errors:
            errors.append({"row": r_num, "errors": row_errors})
        else:
            seen_stems.add(stem.lower())
            valid_rows.append({
                "row": r_num,
                "stem": stem,
                "question_type": q_type,
                "description": row.get("description", ""),
                "explanation": row.get("explanation", ""),
                "reference_source": row.get("reference_source", ""),
                "difficulty_label": row.get("difficulty_label", ""),
                "options": options,
                "tag_codes": [t.strip() for t in row.get("tags", "").split(",") if t.strip()],
            })

    return valid_rows, errors


@transaction.atomic
def create_questions_from_validated_rows(valid_rows: list[dict[str, Any]], actor) -> list[Question]:
    created_questions: list[Question] = []
    for item in valid_rows:
        q = Question.objects.create(
            question_code=next_question_code(),
            question_type=item["question_type"],
            status=QuestionStatus.DRAFT,
            latest_version_number=1,
            created_by=actor,
            updated_by=actor,
        )
        ver = QuestionVersion.objects.create(
            question=q,
            version_number=1,
            stem=item["stem"],
            description=item["description"],
            explanation=item["explanation"],
            reference_source=item["reference_source"],
            difficulty_label=item["difficulty_label"],
            status=QuestionStatus.DRAFT,
            created_by=actor,
        )
        tag_ids = []
        for code in item["tag_codes"]:
            tv = TagValue.objects.filter(code=code, is_active=True).first()
            if tv:
                tag_ids.append(str(tv.id))
        apply_options_and_tags(ver, item["options"], tag_ids, actor=actor)
        q.current_version = ver
        q.save(update_fields=["current_version"])
        created_questions.append(q)
    return created_questions
