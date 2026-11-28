import unittest

from engine.feynman import (
    DEEP_WALK_VERSION,
    _build_local_walk,
    _de_dash,
    _merge_humanized,
    _merge_str,
    _normalize_walk,
    _numbers_preserved,
    _polish_prose,
    _quality_issues,
    _terms_preserved,
    prepare_walk_for_reader,
)


def raw_walk():
    return {
        "news_summary": "Inflation stayed above 6% for a third month and the RBI held the repo rate at 6.5%.",
        "importance_score": "8/10",
        "what": {
            "title": "The RBI held rates again",
            "kicker": "A hold, not a cut",
            "bridge": "",
            "body": (
                "The Monetary Policy Committee kept the [[repo rate|the rate at which the RBI lends short-term money to banks]] "
                "at 6.5% for the third meeting in a row. Consumer inflation was 6.2% in October, above the RBI's 4% target. "
                "Food prices drove most of the increase."
            ),
        },
        "meaning": {
            "bridge": "The rate decision is one number. The reason behind it is the story.",
            "title": "What this news is really saying",
            "kicker": "A hold with a warning",
            "body": (
                "The headline says the RBI held rates. The framing suggests patience. The substance is that inflation "
                "has stayed above the tolerance band for a quarter, and the committee is not ready to claim victory. "
                "The statement leaves out the food basket details that drove the number. It also does not say how long "
                "the hold will last. That is a real omission for anyone planning a home loan."
            ),
            "honest_translation": (
                "The headline says rates are on hold. In plain terms, borrowing costs stay high because food prices are still rising."
            ),
            "verdict": "mixed",
            "verdict_reason": (
                "The decision is real and useful, but the coverage treats a hold as a strategy when it is mainly a response to food inflation."
            ),
        },
        "ripple": {
            "bridge": "A rate hold reaches households through the loans they already carry.",
            "title": "What is happening in the real world",
            "kicker": "The same decision, six seats",
            "intro": "The first effects arrive on loan repricing dates and in food prices, not in the headline.",
            "sections": [
                {
                    "who": "People with the least room to absorb it",
                    "body": (
                        "A daily-wage household meets the hold through food and fuel prices, not through a loan. "
                        "The pressure is immediate and there is no cushion to absorb it."
                    ),
                },
                {
                    "who": "Lower-middle households and small businesses",
                    "body": (
                        "A small shop with a working-capital loan sees no relief on its interest cost. "
                        "If demand is soft, the hold keeps the squeeze in place."
                    ),
                },
                {
                    "who": "Salaried professionals",
                    "body": (
                        "A floating-rate home loan stays at the same EMI. New borrowers face the same rate. "
                        "The job market and rent matter more than the announcement itself."
                    ),
                },
                {
                    "who": "The wealthy and the ultra-rich",
                    "body": (
                        "Large borrowers and asset owners can wait, refinance and move money across assets. "
                        "The same hold that pinches a small borrower is easier to absorb with liquidity."
                    ),
                },
                {
                    "who": "People inside finance",
                    "body": (
                        "Bond traders read the guidance, banks read their margins, and equity investors read future demand. "
                        "Their horizons and information differ, so their reactions can diverge."
                    ),
                },
                {
                    "who": "The state, the country and the world",
                    "body": (
                        "The government's borrowing cost stays elevated, the currency reacts to the rate gap, "
                        "and foreign capital compares local yields with safer alternatives abroad."
                    ),
                },
            ],
            "you": (
                "You earn ₹50,000 a month and keep ₹2,00,000 in a savings account. The hold does not change your salary "
                "or your deposit rate today. It matters if you plan to take a loan, because the repricing will not get cheaper yet."
            ),
        },
        "action": {
            "bridge": "The rate is not yours to set, but the loan you carry is yours to check.",
            "title": "What you can do",
            "kicker": "A small check, not a trade",
            "body": (
                "This decision changes little about your monthly cash flow if you have no loan. It changes the cost of a future home or car loan. "
                "The habit it exposes is treating a rate announcement as a signal to act. The useful response is to check the rate on any loan you already carry "
                "and the reset date in its contract. If you have savings in a bank account, compare the deposit rate with inflation, not with a headline. "
                "The long game is built from a few boring checks repeated over years."
            ),
            "small_action": "Find the reset date on any floating-rate loan you carry and write it down.",
            "ignore": ["Predictions about the next policy meeting", "Anyone's claim that this is the last hold"],
            "durable_lesson": "A rate decision is a cost of borrowing, not a prediction of prices.",
        },
    }


def v1_walk():
    return {
        "news_summary": "An older walk.",
        "importance_score": 7,
        "what": {"title": "What happened", "kicker": "Old kicker", "body": "The old fact body."},
        "claim": {
            "claim": "The old claim.",
            "signal_call": "signal",
            "signal_reason": "The old reason.",
            "who_benefits": "The old beneficiary.",
            "left_out": "The old omission.",
            "falsify": "The old test.",
            "fine_print": ["Fee one", "Fee two"],
        },
        "money": {
            "moves": [{"move": "Check the reset date", "amount": "₹0", "why": "It is free."}],
            "dont_do": ["Do not trade on the headline"],
        },
        "human": {"rule": "Ask who pays."},
        "meta": {"generated_at": "2026-11-15 09:00:00 UTC"},
    }


class NumberAndTermPreservationTests(unittest.TestCase):
    def test_numbers_preserved_allows_added_numbers(self):
        self.assertTrue(_numbers_preserved("25 bps and ₹1,00,000", "25 bps, ₹1,00,000, plus 12%"))

    def test_numbers_preserved_rejects_dropped_numbers(self):
        self.assertFalse(_numbers_preserved("25 bps and 6.5%", "a small move"))

    def test_terms_preserved_requires_every_chip(self):
        self.assertTrue(
            _terms_preserved(
                "[[repo rate|one definition]] and [[EMI|another]]",
                "[[EMI|changed]] and [[repo rate|changed again]]",
            )
        )
        self.assertFalse(_terms_preserved("[[repo rate|one definition]]", "the repo rate"))


class MergeTests(unittest.TestCase):
    def test_merge_rejects_a_rewrite_that_drops_glossary_markup(self):
        container = {"body": "The [[repo rate|the rate banks pay]] rose 25 bps."}
        changed = [False]

        _merge_str(container, {"body": "The repo rate rose 25 bps."}, "body", changed)

        self.assertIn("[[repo rate", container["body"])
        self.assertFalse(changed[0])

    def test_merge_accepts_a_rewrite_that_keeps_numbers_and_markup(self):
        container = {"body": "The [[repo rate|the rate banks pay]] rose 25 bps."}
        changed = [False]

        _merge_str(
            container,
            {"body": "The [[repo rate|what banks pay]] rose 25 bps, a small move."},
            "body",
            changed,
        )

        self.assertEqual(container["body"], "The [[repo rate|what banks pay]] rose 25 bps, a small move.")
        self.assertTrue(changed[0])

    def test_merge_rejects_a_rewrite_that_drops_a_number(self):
        container = {"body": "The rate rose 25 bps."}
        changed = [False]

        _merge_str(container, {"body": "The rate rose."}, "body", changed)

        self.assertEqual(container["body"], "The rate rose 25 bps.")
        self.assertFalse(changed[0])

    def test_humanizer_never_changes_the_number_of_ripple_sections(self):
        walk = _normalize_walk(raw_walk(), "RBI holds rates", "text", "Banking & RBI")
        before = [dict(section) for section in walk["ripple"]["sections"]]

        _merge_humanized(
            walk,
            {"ripple": {"sections": [{"who": "Only one layer", "body": "One short body."}]}},
        )

        self.assertEqual(len(walk["ripple"]["sections"]), len(before))
        self.assertEqual(walk["ripple"]["sections"][0]["body"], before[0]["body"])


class DashCleanupTests(unittest.TestCase):
    def test_single_dash_becomes_a_comma(self):
        self.assertEqual(_de_dash("He paused — then left."), "He paused, then left.")

    def test_paired_dashes_become_parentheses(self):
        result = _de_dash("The policy — announced late — affects 2024–25.")
        self.assertIn("(announced late)", result)
        self.assertIn("2024-25", result)
        self.assertNotIn("—", result)
        self.assertNotIn("–", result)

    def test_dash_before_a_capital_ends_the_sentence(self):
        self.assertEqual(_de_dash("One thing — Control."), "One thing. Control.")

    def test_polish_reaches_nested_prose(self):
        walk = _normalize_walk(raw_walk(), "RBI holds rates", "text", "Banking & RBI")
        walk["ripple"]["sections"][0]["body"] = "A — B."
        walk["action"]["ignore"][0] = "C — D."
        walk["news_summary"] = "E — F."

        _polish_prose(walk)

        joined = str(walk)
        self.assertNotIn("—", joined)
        self.assertNotIn("–", joined)


class NormalizationTests(unittest.TestCase):
    def test_normalize_builds_the_four_part_contract(self):
        walk = _normalize_walk(raw_walk(), "RBI holds rates", "text", "Banking & RBI")

        self.assertIsNotNone(walk)
        self.assertEqual(walk["meta"]["structure_version"], DEEP_WALK_VERSION)
        self.assertEqual(walk["meta"]["humanizer"], "pending")
        self.assertEqual(walk["meaning"]["verdict"], "mixed")
        self.assertEqual(walk["importance_score"], 8)
        self.assertEqual(len(walk["ripple"]["sections"]), 6)
        self.assertGreaterEqual(walk["reading_minutes"], 4)

    def test_normalize_accepts_a_wrapped_walk(self):
        raw = {"walk": raw_walk(), "news_summary": "Top-level summary", "importance_score": 9}

        walk = _normalize_walk(raw, "RBI holds rates", "text", "Banking & RBI")

        self.assertEqual(walk["news_summary"], "Top-level summary")
        self.assertEqual(walk["importance_score"], 9)

    def test_normalize_rejects_a_missing_part(self):
        raw = raw_walk()
        del raw["ripple"]

        self.assertIsNone(_normalize_walk(raw, "RBI holds rates", "text", "Banking & RBI"))

    def test_quality_gate_flags_missing_translation_and_ignore_list(self):
        raw = raw_walk()
        raw["meaning"]["honest_translation"] = ""
        raw["action"]["ignore"] = []

        walk = _normalize_walk(raw, "RBI holds rates", "text", "Banking & RBI")
        issues = _quality_issues(walk)

        self.assertTrue(any("honest translation" in issue.lower() for issue in issues))
        self.assertTrue(any("2 things" in issue for issue in issues))


class ReaderStateTests(unittest.TestCase):
    def test_v2_walk_is_returned_as_a_deep_walk(self):
        walk = _normalize_walk(raw_walk(), "RBI holds rates", "text", "Banking & RBI")

        prepared, source = prepare_walk_for_reader({"deep_explanation": walk})

        self.assertEqual(source, "deep")
        self.assertEqual(prepared["meta"]["structure_version"], DEEP_WALK_VERSION)

    def test_v1_walk_becomes_a_partial_legacy_walk(self):
        prepared, source = prepare_walk_for_reader({"deep_explanation": v1_walk()})

        self.assertEqual(source, "legacy")
        self.assertTrue(prepared["meta"]["needs_rebuild"])
        self.assertNotIn("ripple", prepared)
        self.assertEqual(prepared["meaning"]["verdict"], "information")
        self.assertEqual(prepared["action"]["small_action"], "Check the reset date")

    def test_article_without_any_walk_is_unexplained(self):
        prepared, source = prepare_walk_for_reader(
            {"title": "A story", "raw_summary": "A plain summary with no older analysis."}
        )

        self.assertEqual(source, "unexplained")
        self.assertTrue(prepared["meta"]["unexplained"])
        self.assertIn("what", prepared)
        self.assertNotIn("meaning", prepared)

    def test_article_with_old_columns_is_a_partial_legacy_walk(self):
        article = {
            "title": "A story",
            "news_summary": "A plain summary.",
            "feynman_eli5": "An old explanation.",
            "detective_loopholes": "Loophole one\nLoophole two",
            "actionable_blueprint": "Action one\nAction two",
            "feynman_money_psychology": "Old psychology.",
        }

        prepared, source = prepare_walk_for_reader(article)

        self.assertEqual(source, "legacy")
        self.assertTrue(prepared["meta"]["needs_rebuild"])
        self.assertIn("meaning", prepared)
        self.assertIn("action", prepared)
        self.assertNotIn("ripple", prepared)

    def test_local_walk_still_has_all_four_parts_and_no_dashes(self):
        walk = _build_local_walk("A story", "Some article text. " * 40, "Stocks & Equity")

        self.assertEqual(walk["meta"]["generator"], "local")
        for key in ("what", "meaning", "ripple", "action"):
            self.assertIn(key, walk)
        self.assertEqual(len(walk["ripple"]["sections"]), 6)
        self.assertNotIn("—", str(walk))
        self.assertNotIn("–", str(walk))


if __name__ == "__main__":
    unittest.main()
