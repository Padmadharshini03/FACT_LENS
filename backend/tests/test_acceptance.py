"""Acceptance tests from the sample case document, run against the pure engine (no DB, no AI)."""
from collections import Counter

from app.sample_data import SAMPLE_CASES
from app.services.comparison import Bundle, compare
from app.services.extraction import extract_statement


def run_case(case_id: str):
    case = next(c for c in SAMPLE_CASES if c["id"] == case_id)
    bundles = [Bundle(f"s{i}", f"w{i}", label, text, extract_statement(text)) for i, (label, _, text) in enumerate(case["statements"])]
    findings = compare(case_id, bundles)
    for f in findings:  # every finding must keep source excerpts that exist verbatim in the original text
        assert f.facts_a or f.events_a
        for fact in f.facts_a:
            assert fact.excerpt in f.a.text
            assert f.a.text[fact.span[0]:fact.span[1]]
        for fact in f.facts_b:
            assert fact.excerpt in f.b.text
    return [f for f in findings if f.category != "insufficient_context"]


def pairs(findings, category):
    return {tuple(sorted((f.a.witness_label, f.b.witness_label))) for f in findings if f.category == category}


def test_case_001_time_count_door():
    f = run_case("CASE-001")
    expected = {("Witness A", "Witness B"), ("Witness B", "Witness C")}
    assert pairs(f, "time") == expected
    assert pairs(f, "quantity") == expected
    assert pairs(f, "state") == expected
    assert not pairs(f, "object")  # van colour consistent
    assert not pairs(f, "date")


def test_case_002_jacket_and_laptops():
    f = run_case("CASE-002")
    expected = {("Witness A", "Witness B"), ("Witness B", "Witness C")}
    assert pairs(f, "object") == expected
    assert pairs(f, "quantity") == expected
    assert not pairs(f, "time")
    for x in f:
        if x.category == "object":
            assert "does not assume" in x.caveat  # no invented identity


def test_case_003_no_false_positives():
    assert run_case("CASE-003") == []


def test_case_004_sequence():
    f = run_case("CASE-004")
    assert Counter(x.category for x in f) == Counter({"sequence": 1})


def test_normalization_equivalent_times():
    a = extract_statement("The red van entered the gate at 8 PM.")
    b = extract_statement("At 20:00 the red van entered the gate.")
    assert compare("X", [Bundle("1", "1", "A", "", a), Bundle("2", "2", "B", "", b)]) == []


def test_missing_info_is_not_contradiction():
    a = extract_statement("A blue car entered the lot at 6 PM. Two people were inside the car.")
    b = extract_statement("A blue car entered the lot at 6 PM.")
    assert compare("X", [Bundle("1", "1", "A", "", a), Bundle("2", "2", "B", "", b)]) == []
