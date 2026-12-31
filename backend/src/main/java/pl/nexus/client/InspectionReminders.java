package pl.nexus.client;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import pl.nexus.mail.Notifications;

@Component
public class InspectionReminders {

    private static final int DAYS_BEFORE = 14;

    private final DeviceRepository devices;
    private final Notifications notifications;

    InspectionReminders(DeviceRepository devices, Notifications notifications) {
        this.devices = devices;
        this.notifications = notifications;
    }

    /** Jedno przypomnienie na każdy termin. Odpowiedź klienta wraca jako zwykłe zgłoszenie e-mail. */
    @Scheduled(cron = "0 0 8 * * *")
    @Transactional
    public void send() {
        for (Device d : devices.findToRemind(LocalDate.now().plusDays(DAYS_BEFORE))) {
            notifications.send(d.client.email, "Przegląd urządzenia " + d.label(), """
                    Dzień dobry,

                    termin przeglądu urządzenia %s%s przypada %s.

                    Aby umówić wizytę, prosimy odpowiedzieć na tę wiadomość.
                    """.formatted(d.label(), d.location == null ? "" : " (" + d.location + ")",
                    d.nextInspectionOn.format(DateTimeFormatter.ofPattern("dd.MM.yyyy"))));
            d.reminderSentFor = d.nextInspectionOn;
        }
    }
}
