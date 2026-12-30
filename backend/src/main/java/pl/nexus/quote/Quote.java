package pl.nexus.quote;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

@Entity
public class Quote {
    public enum Status { DRAFT, SENT, ACCEPTED, REJECTED }

    @Embeddable
    public record Item(@NotBlank String name,
                       @NotNull @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal quantity,
                       @NotNull @DecimalMin("0") @Digits(integer = 10, fraction = 2) BigDecimal unitPrice,
                       @Min(0) @Max(23) int vatRate) {
        BigDecimal net() {
            return quantity.multiply(unitPrice).setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal gross() {
            return net().add(net().multiply(BigDecimal.valueOf(vatRate)).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP));
        }
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long orderId;
    @Enumerated(EnumType.STRING)
    public Status status = Status.DRAFT;
    public UUID token = UUID.randomUUID();
    public LocalDateTime createdAt = LocalDateTime.now();
    public LocalDateTime decidedAt;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "quote_item", joinColumns = @JoinColumn(name = "quote_id"))
    @OrderColumn(name = "position")
    public List<Item> items = new ArrayList<>();

    public BigDecimal getNet() {
        return sum(Item::net);
    }

    public BigDecimal getGross() {
        return sum(Item::gross);
    }

    private BigDecimal sum(Function<Item, BigDecimal> value) {
        return items.stream().map(value).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
