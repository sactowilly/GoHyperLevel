package org.gohigh.android.util

import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToLong

/** English formatting for money, numbers and relative times. */
object Fmt {
    private val ENGLISH = Locale.UK
    private val symbols = DecimalFormatSymbols(ENGLISH)

    private fun currencySymbol(currency: String) = when (currency.uppercase()) {
        "EUR", "" -> "€"
        "USD" -> "$"
        "CHF" -> "CHF"
        "GBP" -> "£"
        else -> currency.uppercase()
    }

    /** 1,234.56 € (cents shown only below 100 € or when cents2 is true). */
    fun money(cents: Long, currency: String = "EUR", cents2: Boolean? = null): String {
        val euros = cents / 100.0
        val showCents = cents2 ?: (abs(cents) < 10_000 && cents % 100 != 0L)
        val pattern = if (showCents) "#,##0.00" else "#,##0"
        val value = if (showCents) euros else (euros).roundToLong().toDouble()
        return DecimalFormat(pattern, symbols).format(value) + " " + currencySymbol(currency)
    }

    /** Short money for compact widgets, such as 980 €, 12.3k € or 1.2m €. */
    fun moneyShort(cents: Long, currency: String = "EUR"): String {
        val euros = cents / 100.0
        val sym = currencySymbol(currency)
        val a = abs(euros)
        return when {
            a >= 1_000_000 -> DecimalFormat("#,##0.#", symbols).format(euros / 1_000_000) + "m $sym"
            a >= 10_000 -> DecimalFormat("#,##0", symbols).format(euros / 1_000) + "k $sym"
            a >= 1_000 -> DecimalFormat("#,##0.#", symbols).format(euros / 1_000) + "k $sym"
            else -> DecimalFormat("#,##0", symbols).format(euros) + " $sym"
        }
    }

    fun number(n: Long): String = DecimalFormat("#,##0", symbols).format(n)

    fun decimal(d: Double, digits: Int = 1): String =
        DecimalFormat(if (digits == 0) "#,##0" else "#,##0." + "0".repeat(digits), symbols).format(d)

    fun parseInstant(iso: String?): Instant? = iso?.let { runCatching { Instant.parse(it) }.getOrNull() }

    /** Compact labels such as "just now", "5 min ago", "2 hr ago" or "3 days ago". */
    fun ago(thenMs: Long, nowMs: Long): String {
        val d = Duration.ofMillis((nowMs - thenMs).coerceAtLeast(0))
        return when {
            d.toMinutes() < 1 -> "just now"
            d.toMinutes() < 60 -> "${d.toMinutes()} min ago"
            d.toHours() < 24 -> "${d.toHours()} hr ago"
            d.toDays() == 1L -> "1 day ago"
            else -> "${d.toDays()} days ago"
        }
    }

    /** Compact time for list rows, such as 14:30, "yesterday", "Mon" or "12 Oct". */
    fun shortTime(iso: String?, nowMs: Long, zone: ZoneId = ZoneId.systemDefault()): String {
        val t = parseInstant(iso)?.atZone(zone) ?: return ""
        val today = Instant.ofEpochMilli(nowMs).atZone(zone).toLocalDate()
        val day = t.toLocalDate()
        return when {
            day == today -> t.format(HHMM)
            day == today.minusDays(1) -> "yesterday"
            day.isAfter(today.minusDays(7)) && day.isBefore(today) -> t.format(DateTimeFormatter.ofPattern("EEE", ENGLISH))
            else -> t.format(DateTimeFormatter.ofPattern("d MMM", ENGLISH))
        }
    }

    fun clock(iso: String?, zone: ZoneId = ZoneId.systemDefault()): String =
        parseInstant(iso)?.atZone(zone)?.format(HHMM) ?: ""

    /** "Today", "Tomorrow", "Yesterday" or "Mon, 12 Oct". */
    fun dayLabel(date: LocalDate, today: LocalDate): String = when (date) {
        today -> "Today"
        today.plusDays(1) -> "Tomorrow"
        today.minusDays(1) -> "Yesterday"
        else -> date.format(DateTimeFormatter.ofPattern("EEE, d MMM", ENGLISH))
    }

    /** The server stores date-only due dates as UTC midnight ("2026-10-04T00:00:00.000Z"). */
    fun isDateOnly(iso: String?): Boolean = iso != null && DATE_ONLY.matches(iso)

    private fun dueDate(iso: String, zone: ZoneId): LocalDate? =
        if (isDateOnly(iso)) runCatching { LocalDate.parse(iso.substring(0, 10)) }.getOrNull()
        else parseInstant(iso)?.atZone(zone)?.toLocalDate()

    /** Task due labels such as "overdue", "today 14:00", "tomorrow" or "Fri 16 Oct". */
    fun due(iso: String?, nowMs: Long, zone: ZoneId = ZoneId.systemDefault()): String {
        if (iso == null) return ""
        val day = dueDate(iso, zone) ?: return ""
        val now = Instant.ofEpochMilli(nowMs).atZone(zone)
        val today = now.toLocalDate()
        val time: ZonedDateTime? = if (isDateOnly(iso)) null else parseInstant(iso)?.atZone(zone)
        val t = time?.format(HHMM)
        return when {
            day.isBefore(today) -> "overdue"
            day == today -> if (t != null) "today $t" else "today"
            day == today.plusDays(1) -> if (t != null) "tomorrow $t" else "tomorrow"
            else -> day.format(DateTimeFormatter.ofPattern("EEE d MMM", ENGLISH))
        }
    }

    /** Due before today (local), or a timed task whose time has passed. */
    fun isOverdue(iso: String?, nowMs: Long, zone: ZoneId = ZoneId.systemDefault()): Boolean {
        if (iso == null) return false
        val day = dueDate(iso, zone) ?: return false
        val today = Instant.ofEpochMilli(nowMs).atZone(zone).toLocalDate()
        if (day.isBefore(today)) return true
        if (isDateOnly(iso) || day != today) return false
        return (parseInstant(iso)?.toEpochMilli() ?: Long.MAX_VALUE) < nowMs
    }

    fun duration(seconds: Int?): String {
        val s = seconds ?: return ""
        return if (s < 60) "${s}s" else "${s / 60}:${"%02d".format(ENGLISH, s % 60)} min"
    }

    /** Percentage change label like "+12 %" (null when not computable). */
    fun percentChange(now: Double, before: Double): String? {
        if (before == 0.0) return null
        val p = (now - before) / abs(before) * 100
        val r = p.roundToLong()
        return (if (r > 0) "+" else "") + r + " %"
    }

    private val HHMM = DateTimeFormatter.ofPattern("HH:mm", ENGLISH)
    private val DATE_ONLY = Regex("""^\d{4}-\d{2}-\d{2}(T00:00(:00(\.0+)?)?Z)?$""")
}
