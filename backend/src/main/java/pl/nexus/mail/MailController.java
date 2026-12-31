package pl.nexus.mail;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
class MailController {

    record EmailRequest(@NotBlank String messageId, @NotBlank String from, String subject, String text) {}

    private final EmailService service;
    private final IncomingEmailRepository emails;
    private final Notifications notifications;

    MailController(EmailService service, IncomingEmailRepository emails, Notifications notifications) {
        this.service = service;
        this.emails = emails;
        this.notifications = notifications;
    }

    @GetMapping("/emails")
    List<IncomingEmail> list() {
        return emails.findTop200ByOrderByIdDesc();
    }

    @PostMapping("/emails/{id}/analyze")
    IncomingEmail analyze(@PathVariable Long id) {
        return service.process(id);
    }

    @DeleteMapping("/emails/{id}")
    void delete(@PathVariable Long id) {
        service.delete(id);
    }

    // --- wywoływane przez n8n ---

    @PostMapping("/integration/emails")
    Map<String, Object> receive(@Valid @RequestBody EmailRequest r) {
        IncomingEmail e = service.receive(r.messageId(), r.from(), r.subject(), r.text());
        return Map.of("id", e.id, "status", e.status);
    }

    @PostMapping("/integration/notifications/claim")
    List<Notifications.Message> claim() {
        return notifications.claim();
    }

    @PostMapping("/integration/notifications/{id}/sent")
    void sent(@PathVariable Long id) {
        notifications.markSent(id);
    }
}
