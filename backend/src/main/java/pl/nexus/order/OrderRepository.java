package pl.nexus.order;

import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface OrderRepository extends JpaRepository<WorkOrder, Long>, JpaSpecificationExecutor<WorkOrder> {
    @Query("""
            select o from WorkOrder o where o.technician is not null and o.status <> pl.nexus.order.OrderStatus.CANCELLED
            and o.endsAt > :from and o.startsAt < :to order by o.startsAt""")
    List<WorkOrder> findBusy(LocalDateTime from, LocalDateTime to);
}
