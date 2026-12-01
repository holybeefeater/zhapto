from darkxray.taxonomy import PATTERNS, PatternId, get


def test_exactly_13_patterns_with_unique_annexure_numbers():
    assert len(PATTERNS) == 13 == len(PatternId)
    assert sorted(p.annexure_no for p in PATTERNS.values()) == list(range(1, 14))


def test_every_pattern_is_complete():
    for p in PATTERNS.values():
        assert p.definition and p.name and p.weight > 0 and len(p.signals) >= 1
        assert f"item {p.annexure_no}" in p.citation and "Annexure 1" in p.citation


def test_get_accepts_string_and_enum():
    assert get("drip_pricing") is PATTERNS[PatternId.DRIP_PRICING]
    assert get(PatternId.NAGGING).annexure_no == 10
