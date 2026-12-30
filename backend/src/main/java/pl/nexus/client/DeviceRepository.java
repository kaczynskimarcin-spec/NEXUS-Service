package pl.nexus.client;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface DeviceRepository extends JpaRepository<Device, Long> {
    List<Device> findByClientIdOrderByManufacturer(Long clientId);

    List<Device> findByNextInspectionOnLessThanEqualOrderByNextInspectionOn(LocalDate day);

    @Query("""
            select d from Device d where d.nextInspectionOn <= :day and d.client.email is not null
            and (d.reminderSentFor is null or d.reminderSentFor <> d.nextInspectionOn)""")
    List<Device> findToRemind(LocalDate day);
}
