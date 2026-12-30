package pl.nexus.order;

import jakarta.persistence.*;
import java.time.LocalDateTime;
import pl.nexus.Category;
import pl.nexus.client.Client;
import pl.nexus.client.Device;
import pl.nexus.user.AppUser;

@Entity
public class WorkOrder {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @Version
    public long version;
    @ManyToOne(optional = false)
    public Client client;
    @ManyToOne
    public Device device;
    @Enumerated(EnumType.STRING)
    public Category category;
    @Enumerated(EnumType.STRING)
    public OrderType type;
    public boolean urgent;
    public String description;
    @Enumerated(EnumType.STRING)
    public OrderStatus status = OrderStatus.NEW;
    @ManyToOne
    public AppUser technician;
    public LocalDateTime startsAt;
    public LocalDateTime endsAt;
    public String workDone;
    public LocalDateTime createdAt = LocalDateTime.now();
    public LocalDateTime startedAt;
    public LocalDateTime completedAt;
}
