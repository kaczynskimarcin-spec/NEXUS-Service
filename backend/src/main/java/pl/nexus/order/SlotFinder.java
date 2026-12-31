package pl.nexus.order;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;
import pl.nexus.Category;
import pl.nexus.user.Absence;
import pl.nexus.user.AbsenceRepository;
import pl.nexus.user.AppUser;
import pl.nexus.user.Role;
import pl.nexus.user.UserRepository;

/** Najbliższy wolny termin u technika z odpowiednią kompetencją (dni robocze, godziny pracy, bez nieobecności). */
@Component
public class SlotFinder {

    static final Duration VISIT = Duration.ofHours(2);
    private static final int DAYS_AHEAD = 30;

    public record Slot(AppUser technician, LocalDateTime startsAt, LocalDateTime endsAt) {}

    private final UserRepository users;
    private final AbsenceRepository absences;
    private final OrderRepository orders;

    SlotFinder(UserRepository users, AbsenceRepository absences, OrderRepository orders) {
        this.users = users;
        this.absences = absences;
        this.orders = orders;
    }

    /** Pilne zlecenia od następnej pełnej godziny, pozostałe od jutra. */
    public Optional<Slot> find(Category category, boolean urgent, LocalDateTime now) {
        LocalDateTime earliest = urgent
                ? now.withMinute(0).withSecond(0).withNano(0).plusHours(1)
                : now.toLocalDate().plusDays(1).atStartOfDay();
        List<AppUser> technicians = users.findByRoleAndActiveTrueOrderByFullName(Role.TECHNICIAN).stream()
                .filter(t -> t.skills.contains(category)).toList();
        List<Absence> away = absences.findByEndsOnGreaterThanEqualOrderByStartsOn(earliest.toLocalDate());
        List<WorkOrder> busy = orders.findBusy(earliest, earliest.plusDays(DAYS_AHEAD + 1));

        for (int i = 0; i <= DAYS_AHEAD; i++) {
            LocalDate day = earliest.toLocalDate().plusDays(i);
            if (day.getDayOfWeek() == DayOfWeek.SATURDAY || day.getDayOfWeek() == DayOfWeek.SUNDAY
                    || Holidays.contains(day)) {
                continue;
            }
            Slot best = null;
            for (AppUser t : technicians) {
                if (away.stream().anyMatch(a -> a.userId.equals(t.id)
                        && !day.isBefore(a.startsOn) && !day.isAfter(a.endsOn))) {
                    continue;
                }
                LocalDateTime start = day.atTime(t.workStart);
                if (start.isBefore(earliest)) {
                    start = earliest;
                }
                for (WorkOrder o : busy) { // posortowane po początku wizyty
                    if (o.technician.id.equals(t.id)
                            && o.startsAt.isBefore(start.plus(VISIT)) && o.endsAt.isAfter(start)) {
                        start = o.endsAt;
                    }
                }
                LocalDateTime end = start.plus(VISIT);
                if (!end.isAfter(day.atTime(t.workEnd)) && (best == null || start.isBefore(best.startsAt()))) {
                    best = new Slot(t, start, end);
                }
            }
            if (best != null) {
                return Optional.of(best);
            }
        }
        return Optional.empty();
    }
}
