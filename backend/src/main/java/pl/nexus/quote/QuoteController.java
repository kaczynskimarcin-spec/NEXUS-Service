package pl.nexus.quote;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import pl.nexus.config.Errors;
import pl.nexus.mail.Notifications;
import pl.nexus.order.OrderService;
import pl.nexus.order.WorkOrder;

@RestController
@RequestMapping("/api")
@Transactional
public class QuoteController {

    public record QuoteRequest(@NotEmpty @Valid List<Quote.Item> items) {}

    /** To, co widzi klient pod linkiem z wiadomości. */
    public record PublicQuote(String order, String description, Quote.Status status,
                              List<Quote.Item> items, BigDecimal net, BigDecimal gross) {}

    private final QuoteRepository quotes;
    private final OrderService orders;
    private final Notifications notifications;
    private final String appUrl;

    QuoteController(QuoteRepository quotes, OrderService orders, Notifications notifications,
                    @Value("${nexus.app-url}") String appUrl) {
        this.quotes = quotes;
        this.orders = orders;
        this.notifications = notifications;
        this.appUrl = appUrl;
    }

    @GetMapping("/orders/{orderId}/quotes")
    List<Quote> list(@PathVariable Long orderId) {
        return quotes.findByOrderIdOrderById(orderId);
    }

    @PostMapping("/orders/{orderId}/quotes")
    Quote create(@PathVariable Long orderId, @Valid @RequestBody QuoteRequest r) {
        Quote q = new Quote();
        q.orderId = orders.get(orderId).id;
        q.items = r.items();
        return quotes.save(q);
    }

    @PutMapping("/quotes/{id}")
    Quote update(@PathVariable Long id, @Valid @RequestBody QuoteRequest r) {
        Quote q = draft(id);
        q.items = new ArrayList<>(r.items());
        return q;
    }

    @PostMapping("/quotes/{id}/send")
    Quote send(@PathVariable Long id) {
        Quote q = draft(id);
        WorkOrder o = orders.get(q.orderId);
        if (o.client.email == null) {
            throw Errors.conflict("Klient nie ma adresu e-mail");
        }
        q.status = Quote.Status.SENT;
        notifications.send(o.client.email, "Wycena do zlecenia " + OrderService.number(o), """
                Dzień dobry,

                przygotowaliśmy dla Państwa wycenę.

                Kwota brutto: %s zł

                Zobacz wycenę: %s/wycena/%s
                """.formatted(q.getGross().toPlainString().replace('.', ','), appUrl, q.token));
        return q;
    }

    private Quote draft(Long id) {
        Quote q = quotes.findById(id).orElseThrow(Errors::notFound);
        if (q.status != Quote.Status.DRAFT) {
            throw Errors.conflict("Wycena została już wysłana");
        }
        return q;
    }

    @GetMapping("/public/quotes/{token}")
    PublicQuote show(@PathVariable UUID token) {
        Quote q = quotes.findByTokenAndStatusNot(token, Quote.Status.DRAFT).orElseThrow(Errors::notFound);
        WorkOrder o = orders.get(q.orderId);
        return new PublicQuote(OrderService.number(o), o.description, q.status, q.items, q.getNet(), q.getGross());
    }

    @PostMapping("/public/quotes/{token}/{decision:accept|reject}")
    void decide(@PathVariable UUID token, @PathVariable String decision) {
        Quote.Status status = decision.equals("accept") ? Quote.Status.ACCEPTED : Quote.Status.REJECTED;
        if (quotes.decide(token, status, LocalDateTime.now()) == 0) {
            throw Errors.conflict("Na tę wycenę udzielono już odpowiedzi");
        }
    }
}
