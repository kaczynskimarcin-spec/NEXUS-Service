package pl.nexus.order;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.nexus.Category;
import pl.nexus.client.Client;
import pl.nexus.client.Device;
import pl.nexus.config.Errors;
import pl.nexus.mail.Notifications;
import pl.nexus.user.AbsenceRepository;
import pl.nexus.user.AppUser;
import pl.nexus.user.Role;
import pl.nexus.user.UserRepository;

@Service
@Transactional
public class OrderService {

    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    private final OrderRepository orders;
    private final UserRepository users;
    private final AbsenceRepository absences;
    private final SlotFinder slots;
    private final Notifications notifications;

    OrderService(OrderRepository orders, UserRepository users, AbsenceRepository absences,
                 SlotFinder slots, Notifications notifications) {
        this.orders = orders;
        this.users = users;
        this.absences = absences;
        this.slots = slots;
        this.notifications = notifications;
    }

    public WorkOrder create(Client client, Device device, Category category, OrderType type,
                            boolean urgent, String description) {
        WorkOrder o = new WorkOrder();
        o.client = client;
        fill(o, device, category, type, urgent, description);
        propose(o);
        return orders.save(o);
    }

    public WorkOrder update(Long id, Device device, Category category, OrderType type,
                            boolean urgent, String description) {
        WorkOrder o = get(id);
        require(o, OrderStatus.NEW, OrderStatus.PROPOSED, OrderStatus.CONFIRMED, OrderStatus.IN_PROGRESS);
        fill(o, device, category, type, urgent, description);
        return o;
    }

    private void fill(WorkOrder o, Device device, Category category, OrderType type, boolean urgent, String description) {
        if (device != null && !device.client.id.equals(o.client.id)) {
            throw Errors.badRequest("Urządzenie należy do innego klienta");
        }
        o.device = device;
        o.category = category;
        o.type = type;
        o.urgent = urgent;
        o.description = description;
    }

    public WorkOrder proposeAgain(Long id) {
        WorkOrder o = get(id);
        require(o, OrderStatus.NEW, OrderStatus.PROPOSED);
        propose(o);
        if (o.status == OrderStatus.NEW) {
            throw Errors.conflict("Brak wolnego technika z tą kompetencją w ciągu 30 dni");
        }
        return o;
    }

    private void propose(WorkOrder o) {
        slots.find(o.category, o.urgent, LocalDateTime.now()).ifPresent(s -> {
            o.technician = s.technician();
            o.startsAt = s.startsAt();
            o.endsAt = s.endsAt();
            o.status = OrderStatus.PROPOSED;
        });
    }

    /** Ręczny wybór koordynatora. Potwierdzone zlecenie po zmianie terminu wymaga ponownego zatwierdzenia. */
    public WorkOrder schedule(Long id, Long technicianId, LocalDateTime startsAt, LocalDateTime endsAt) {
        WorkOrder o = get(id);
        require(o, OrderStatus.NEW, OrderStatus.PROPOSED, OrderStatus.CONFIRMED);
        AppUser technician = users.findById(technicianId)
                .filter(u -> u.active && u.role == Role.TECHNICIAN).orElseThrow(Errors::notFound);
        if (!endsAt.isAfter(startsAt)) {
            throw Errors.badRequest("Koniec wizyty musi być po jej początku");
        }
        checkPresent(technician, startsAt, endsAt);
        if (o.status == OrderStatus.CONFIRMED && !o.technician.id.equals(technician.id)) {
            notifyTechnicianCancelled(o);
        }
        o.technician = technician;
        o.startsAt = startsAt;
        o.endsAt = endsAt;
        o.status = OrderStatus.PROPOSED;
        return o;
    }

    public WorkOrder confirm(Long id) {
        WorkOrder o = get(id);
        require(o, OrderStatus.PROPOSED);
        if (o.startsAt.isBefore(LocalDateTime.now())) {
            throw Errors.conflict("Termin już minął, wybierz nowy");
        }
        if (!o.technician.active) {
            throw Errors.conflict("Konto technika jest nieaktywne, wybierz innego");
        }
        checkPresent(o.technician, o.startsAt, o.endsAt);
        o.status = OrderStatus.CONFIRMED;
        String when = o.startsAt.format(WHEN);
        notifications.send(o.client.email, "Potwierdzenie wizyty serwisowej " + number(o), """
                Dzień dobry,

                potwierdzamy wizytę serwisową %s.

                Termin: %s
                Technik: %s%s
                Adres: %s
                Zakres: %s
                """.formatted(number(o), when, o.technician.fullName,
                o.technician.phone == null ? "" : ", tel. " + o.technician.phone, orDash(o.client.address), o.description));
        notifications.send(o.technician.email, "Nowe zlecenie " + number(o) + ", " + when, """
                Dzień dobry,

                masz nowe zlecenie%s.

                Zlecenie: %s
                Termin: %s
                Klient: %s, tel. %s
                Adres: %s
                Urządzenie: %s
                Opis: %s
                """.formatted(o.urgent ? ", PILNE" : "", number(o), when, o.client.name, orDash(o.client.phone),
                orDash(o.client.address), o.device == null ? "-" : o.device.label(), o.description));
        return o;
    }

    public WorkOrder cancel(Long id) {
        WorkOrder o = get(id);
        require(o, OrderStatus.NEW, OrderStatus.PROPOSED, OrderStatus.CONFIRMED);
        if (o.status == OrderStatus.CONFIRMED) {
            notifications.send(o.client.email, "Odwołanie wizyty serwisowej " + number(o), """
                    Dzień dobry,

                    wizyta serwisowa %s zaplanowana na %s została odwołana.
                    """.formatted(number(o), o.startsAt.format(WHEN)));
            notifyTechnicianCancelled(o);
        }
        o.status = OrderStatus.CANCELLED;
        return o;
    }

    public WorkOrder start(Long id, AppUser user) {
        WorkOrder o = getFor(id, user);
        require(o, OrderStatus.CONFIRMED);
        o.status = OrderStatus.IN_PROGRESS;
        o.startedAt = LocalDateTime.now();
        return o;
    }

    public WorkOrder complete(Long id, String workDone, AppUser user) {
        WorkOrder o = getFor(id, user);
        require(o, OrderStatus.IN_PROGRESS);
        o.status = OrderStatus.DONE;
        o.workDone = workDone;
        o.completedAt = LocalDateTime.now();
        planNextInspection(o);
        return o;
    }

    /** Przegląd i montaż liczą okres od nowa. Naprawa nie zastępuje przeglądu, więc tylko uzupełnia brakujący termin. */
    private void planNextInspection(WorkOrder o) {
        Device d = o.device;
        if (d != null && d.inspectionIntervalMonths != null
                && (o.type != OrderType.REPAIR || d.nextInspectionOn == null)) {
            d.nextInspectionOn = LocalDate.now().plusMonths(d.inspectionIntervalMonths);
        }
    }

    @Transactional(readOnly = true)
    public WorkOrder get(Long id) {
        return orders.findById(id).orElseThrow(Errors::notFound);
    }

    /** Technik widzi wyłącznie swoje zatwierdzone zlecenia. */
    @Transactional(readOnly = true)
    public WorkOrder getFor(Long id, AppUser user) {
        WorkOrder o = get(id);
        if (user.role == Role.TECHNICIAN && (o.technician == null || !o.technician.id.equals(user.id)
                || o.status == OrderStatus.PROPOSED)) {
            throw Errors.notFound();
        }
        return o;
    }

    public static String number(WorkOrder o) {
        return "ZL-%05d".formatted(o.id);
    }

    private void checkPresent(AppUser technician, LocalDateTime startsAt, LocalDateTime endsAt) {
        if (absences.existsByUserIdAndStartsOnLessThanEqualAndEndsOnGreaterThanEqual(
                technician.id, endsAt.toLocalDate(), startsAt.toLocalDate())) {
            throw Errors.conflict("Technik jest w tym dniu nieobecny");
        }
    }

    private void notifyTechnicianCancelled(WorkOrder o) {
        notifications.send(o.technician.email, "Odwołane zlecenie " + number(o),
                "Zlecenie %s, %s, klient %s zostało zdjęte z Twojego kalendarza.\n"
                        .formatted(number(o), o.startsAt.format(WHEN), o.client.name));
    }

    private static void require(WorkOrder o, OrderStatus... allowed) {
        if (!java.util.List.of(allowed).contains(o.status)) {
            throw Errors.conflict("Ta operacja nie jest możliwa przy obecnym statusie zlecenia");
        }
    }

    private static String orDash(String s) {
        return s == null || s.isBlank() ? "-" : s;
    }
}
