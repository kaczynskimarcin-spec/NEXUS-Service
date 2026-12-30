package pl.nexus.quote;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface QuoteRepository extends JpaRepository<Quote, Long> {
    List<Quote> findByOrderIdOrderById(Long orderId);

    Optional<Quote> findByTokenAndStatusNot(UUID token, Quote.Status status);

    /** Decyzja zapada raz: drugie kliknięcie nie zmieni już żadnego wiersza. */
    @Modifying
    @Query("""
            update Quote q set q.status = :decision, q.decidedAt = :at
            where q.token = :token and q.status = pl.nexus.quote.Quote.Status.SENT""")
    int decide(UUID token, Quote.Status decision, LocalDateTime at);
}
