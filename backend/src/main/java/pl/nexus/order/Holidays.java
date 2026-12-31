package pl.nexus.order;

import java.time.LocalDate;
import java.time.MonthDay;
import java.util.Set;

/** Dni ustawowo wolne w Polsce. Święta wypadające zawsze w niedzielę pominięto. */
final class Holidays {

    private static final Set<MonthDay> FIXED = Set.of(
            MonthDay.of(1, 1), MonthDay.of(1, 6), MonthDay.of(5, 1), MonthDay.of(5, 3), MonthDay.of(8, 15),
            MonthDay.of(11, 1), MonthDay.of(11, 11), MonthDay.of(12, 24), MonthDay.of(12, 25), MonthDay.of(12, 26));

    private Holidays() {}

    static boolean contains(LocalDate day) {
        LocalDate easter = easter(day.getYear());
        return FIXED.contains(MonthDay.from(day))
                || day.equals(easter.plusDays(1)) // Poniedziałek Wielkanocny
                || day.equals(easter.plusDays(60)); // Boże Ciało
    }

    /** Algorytm Meeusa dla kalendarza gregoriańskiego. */
    private static LocalDate easter(int year) {
        int a = year % 19, b = year / 100, c = year % 100;
        int h = (19 * a + b - b / 4 - (b - (b + 8) / 25 + 1) / 3 + 15) % 30;
        int l = (32 + 2 * (b % 4) + 2 * (c / 4) - h - c % 4) % 7;
        int m = (a + 11 * h + 22 * l) / 451;
        int n = h + l - 7 * m + 114;
        return LocalDate.of(year, n / 31, n % 31 + 1);
    }
}
