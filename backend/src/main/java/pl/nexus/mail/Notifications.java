package pl.nexus.mail;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Skrzynka nadawcza: wpis powstaje w tej samej transakcji co zmiana zlecenia, a wysyła go n8n. */
@Component
public class Notifications {

    private record Queued(Long id, String recipient, String subject, String body) {}

    /** Logo (PNG w base64) n8n osadza w treści maila jako cid:logo. */
    public record Message(Long id, String recipient, String subject, String body, String html, String logo) {}

    private final JdbcClient jdbc;
    private final String logo;

    Notifications(JdbcClient jdbc) throws IOException {
        this.jdbc = jdbc;
        this.logo = Base64.getEncoder().encodeToString(new ClassPathResource("mail-logo.png").getContentAsByteArray());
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
                .query(Queued.class).list().stream()
                .map(q -> new Message(q.id, q.recipient, q.subject, q.body.strip() + "\n\n-- \nNEXUS Service\n",
                        MailHtml.render(q.subject, q.body), logo)).toList();
    }

    void markSent(Long id) {
        jdbc.sql("update notification set sent_at = ? where id = ?").params(LocalDateTime.now(), id).update();
    }
}
