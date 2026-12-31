package pl.nexus.mail;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import pl.nexus.client.Client;
import pl.nexus.client.ClientRepository;
import pl.nexus.client.Device;
import pl.nexus.client.DeviceRepository;
import pl.nexus.config.Errors;
import pl.nexus.mail.EmailAnalyzer.Analysis;
import pl.nexus.mail.IncomingEmail.Status;
import pl.nexus.order.OrderService;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final Pattern ADDRESS = Pattern.compile("[^\\s<>\"',;]+@[^\\s<>\"',;]+");

    private final IncomingEmailRepository emails;
    private final ClientRepository clients;
    private final DeviceRepository devices;
    private final EmailAnalyzer analyzer;
    private final OrderService orders;
    private final TransactionTemplate tx;

    EmailService(IncomingEmailRepository emails, ClientRepository clients, DeviceRepository devices,
                 EmailAnalyzer analyzer, OrderService orders, TransactionTemplate tx) {
        this.emails = emails;
        this.clients = clients;
        this.devices = devices;
        this.analyzer = analyzer;
        this.orders = orders;
        this.tx = tx;
    }

    /** Ponowne dostarczenie tej samej wiadomości nie tworzy drugiego zlecenia. */
    public IncomingEmail receive(String messageId, String from, String subject, String body) {
        IncomingEmail known = emails.findByMessageId(messageId).orElse(null);
        if (known != null) {
            return known;
        }
        Matcher address = ADDRESS.matcher(from);
        String sender = null;
        while (address.find()) { // adres jest na końcu nagłówka, po nazwie nadawcy
            sender = address.group().toLowerCase();
        }
        if (sender == null) {
            throw Errors.badRequest("Brak adresu nadawcy");
        }
        IncomingEmail email = new IncomingEmail();
        email.messageId = messageId;
        email.sender = sender;
        email.subject = subject == null ? "" : subject;
        email.body = body == null ? "" : body;
        return process(emails.save(email).id);
    }

    public IncomingEmail process(Long id) {
        IncomingEmail email = emails.findById(id).orElseThrow(Errors::notFound);
        if (email.orderId != null) {
            throw Errors.conflict("Z tej wiadomości powstało już zlecenie");
        }
        try {
            List<Device> known = clients.findByEmail(email.sender)
                    .map(c -> devices.findByClientIdOrderByManufacturer(c.id)).orElse(List.of());
            Analysis analysis = analyzer.analyze(email, known); // poza transakcją, bo trwa kilka sekund
            return tx.execute(s -> apply(id, analysis));
        } catch (RuntimeException e) {
            log.warn("Analiza wiadomości {} nie powiodła się", id, e);
            return tx.execute(s -> {
                IncomingEmail failed = emails.lock(id).orElseThrow(Errors::notFound);
                if (failed.orderId == null) {
                    failed.status = Status.FAILED;
                    failed.error = e instanceof IllegalStateException ? e.getMessage() : "Nie udało się przetworzyć wiadomości";
                }
                return failed;
            });
        }
    }

    /** Zlecenie utworzone z wiadomości zostaje. */
    public void delete(Long id) {
        tx.executeWithoutResult(s -> {
            IncomingEmail email = emails.lock(id).orElseThrow(Errors::notFound);
            if (email.status == Status.NEW) { // n8n ponowiłby dostarczenie i wiadomość by wróciła
                throw Errors.conflict("Trwa analiza tej wiadomości, spróbuj za chwilę");
            }
            emails.delete(email);
        });
    }

    private IncomingEmail apply(Long id, Analysis a) {
        IncomingEmail email = emails.lock(id).orElseThrow(Errors::notFound);
        if (email.orderId != null) {
            return email;
        }
        email.error = null;
        if (!a.serviceRequest()) {
            email.status = Status.IGNORED;
            return email;
        }
        Client client = clients.findByEmail(email.sender).orElseGet(() -> {
            Client c = new Client();
            c.name = a.clientName() == null || a.clientName().isBlank() ? email.sender : a.clientName();
            c.email = email.sender;
            c.phone = a.phone();
            c.address = a.address();
            return clients.save(c);
        });
        Device device = a.deviceId() == null ? null : devices.findById(a.deviceId())
                .filter(d -> d.client.id.equals(client.id)).orElse(null);
        email.orderId = orders.create(client, device, a.category(), a.type(), a.urgent(),
                a.summary().isBlank() ? email.subject : a.summary()).id;
        email.status = Status.PROCESSED;
        return email;
    }
}
