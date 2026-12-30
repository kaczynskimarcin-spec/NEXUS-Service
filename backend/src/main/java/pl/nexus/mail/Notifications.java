package pl.nexus.mail;

import java.time.LocalDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Skrzynka nadawcza: wpis powstaje w tej samej transakcji co zmiana zlecenia, a wysyła go n8n. */
@Component
public class Notifications {

    public record Message(Long id, String recipient, String subject, String body) {}

    private final JdbcClient jdbc;

    Notifications(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public void send(String recipient, String subject, String body) {
        if (recipient == null) {
            return;
        }
        jdbc.sql("insert into notification (recipient, subject, body, created_at) values (?, ?, ?, ?)")
                .params(recipient, subject, body, LocalDateTime.now()).update();
    }

    /** Niepotwierdzona wysyłka wraca do kolejki po 15 minutach, przez maksymalnie 3 dni. */
    List<Message> claim() {
        LocalDateTime now = LocalDateTime.now();
        return jdbc.sql("""
                update notification set claimed_at = :now where id in (
                    select id from notification
                    where sent_at is null and created_at > :oldest and (claimed_at is null or claimed_at < :stale)
                    order by id limit 20 for update skip locked)
                returning id, recipient, subject, body""")
                .param("now", now).param("oldest", now.minusDays(3)).param("stale", now.minusMinutes(15))
                .query(Message.class).list();
    }

    void markSent(Long id) {
        jdbc.sql("update notification set sent_at = ? where id = ?").params(LocalDateTime.now(), id).update();
    }
}
