package pl.nexus.mail;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
public class IncomingEmail {
    public enum Status { NEW, PROCESSED, IGNORED, FAILED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String messageId;
    public String sender;
    public String subject;
    public String body;
    public LocalDateTime receivedAt = LocalDateTime.now();
    @Enumerated(EnumType.STRING)
    public Status status = Status.NEW;
    public String error;
    public Long orderId;
}
