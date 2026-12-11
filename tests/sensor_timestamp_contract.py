"""Synthetic timestamp integrity reference; not an Android runtime test."""
import unittest

def age_ms(source_ns, now_ns, source_clock, now_clock, source_session, now_session):
    if not all(isinstance(x, int) and not isinstance(x, bool) for x in (source_ns, now_ns)):
        return None, "invalid_type"
    if source_clock != now_clock or source_session != now_session:
        return None, "clock_mismatch"
    if source_ns <= 0 or now_ns <= 0:
        return None, "invalid_timestamp"
    if source_ns > now_ns:
        return None, "future_timestamp"
    return (now_ns - source_ns) / 1_000_000, None

class TimestampContract(unittest.TestCase):
    def check(self, source, now, expected_age, expected_reason, clock="elapsed_realtime", now_clock="elapsed_realtime", session="bootA", now_session="bootA"):
        self.assertEqual(age_ms(source, now, clock, now_clock, session, now_session), (expected_age, expected_reason))
    def test_future_one_nanosecond(self): self.check(1_000_000_001, 1_000_000_000, None, "future_timestamp")
    def test_future_two_milliseconds(self): self.check(1_002_000_000, 1_000_000_000, None, "future_timestamp")
    def test_zero(self): self.check(0, 1_000_000_000, None, "invalid_timestamp")
    def test_valid(self): self.check(998_000_000, 1_000_000_000, 2.0, None)
    def test_clock_mismatch(self): self.check(998_000_000, 1_000_000_000, None, "clock_mismatch", now_clock="uptime")
    def test_session_mismatch(self): self.check(998_000_000, 1_000_000_000, None, "clock_mismatch", now_session="bootB")
    def test_negative(self): self.check(-1, 1_000_000_000, None, "invalid_timestamp")
    def test_boolean(self): self.check(True, 1_000_000_000, None, "invalid_type")
    def test_equal_valid(self): self.check(1_000_000_000, 1_000_000_000, 0.0, None)

if __name__ == "__main__":
    unittest.main()
