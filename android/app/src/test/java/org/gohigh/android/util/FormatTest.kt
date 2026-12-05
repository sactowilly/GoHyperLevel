package org.gohigh.android.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class FormatTest {
    private val berlin = ZoneId.of("Europe/Berlin")
    // Sun 2026-10-04 10:00 Berlin
    private val now = Instant.parse("2026-10-04T08:00:00Z").toEpochMilli()

    @Test fun money() {
        assertEquals("1,234 €", Fmt.money(123_400))
        assertEquals("12.50 €", Fmt.money(1_250))
        assertEquals("0 €", Fmt.money(0))
        assertEquals("980 €", Fmt.moneyShort(98_000))
        assertEquals("1.2k €", Fmt.moneyShort(123_400))
        assertEquals("48k €", Fmt.moneyShort(4_812_300))
        assertEquals("1.5m €", Fmt.moneyShort(150_000_000))
        assertEquals("12 $", Fmt.moneyShort(1_200, "USD"))
    }

    @Test fun ago() {
        assertEquals("just now", Fmt.ago(now - 20_000, now))
        assertEquals("5 min ago", Fmt.ago(now - 5 * 60_000, now))
        assertEquals("2 hr ago", Fmt.ago(now - 2 * 3600_000, now))
        assertEquals("1 day ago", Fmt.ago(now - 25 * 3600_000L, now))
        assertEquals("3 days ago", Fmt.ago(now - 3 * 86_400_000L, now))
    }

    @Test fun dueDatesRespectDateOnlyValues() {
        // date-only (UTC midnight) means "that day", not 02:00 local time
        assertEquals("today", Fmt.due("2026-10-04T00:00:00.000Z", now, berlin))
        assertEquals("tomorrow", Fmt.due("2026-10-05T00:00:00.000Z", now, berlin))
        assertEquals("overdue", Fmt.due("2026-10-03T00:00:00.000Z", now, berlin))
        assertEquals("today 16:00", Fmt.due("2026-10-04T14:00:00.000Z", now, berlin))
        assertEquals("tomorrow 09:30", Fmt.due("2026-10-05T07:30:00.000Z", now, berlin))
        assertEquals("Fri 16 Oct", Fmt.due("2026-10-16T00:00:00.000Z", now, berlin))
        assertEquals("", Fmt.due(null, now, berlin))
    }

    @Test fun overdue() {
        assertTrue(Fmt.isOverdue("2026-10-03T00:00:00.000Z", now, berlin))
        assertFalse(Fmt.isOverdue("2026-10-04T00:00:00.000Z", now, berlin)) // due today, not overdue
        assertTrue(Fmt.isOverdue("2026-10-04T07:00:00.000Z", now, berlin)) // timed, already passed
        assertFalse(Fmt.isOverdue("2026-10-04T09:00:00.000Z", now, berlin))
        assertFalse(Fmt.isOverdue(null, now, berlin))
    }

    @Test fun shortTimeAndClock() {
        assertEquals("09:58", Fmt.shortTime("2026-10-04T07:58:00.000Z", now, berlin))
        assertEquals("yesterday", Fmt.shortTime("2026-10-03T07:58:00.000Z", now, berlin))
        assertEquals("Wed", Fmt.shortTime("2026-09-30T07:58:00.000Z", now, berlin))
        assertEquals("1 Sept", Fmt.shortTime("2026-09-01T07:58:00.000Z", now, berlin))
        assertEquals("15:00", Fmt.clock("2026-10-04T13:00:00Z", berlin))
        assertEquals("", Fmt.shortTime("kaputt", now, berlin))
    }

    @Test fun percentChange() {
        assertEquals("+50 %", Fmt.percentChange(3.0, 2.0))
        assertEquals("-25 %", Fmt.percentChange(3.0, 4.0))
        assertNull(Fmt.percentChange(3.0, 0.0))
    }
}
