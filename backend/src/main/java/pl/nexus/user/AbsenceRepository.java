package pl.nexus.user;

import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AbsenceRepository extends JpaRepository<Absence, Long> {
    List<Absence> findByEndsOnGreaterThanEqualOrderByStartsOn(LocalDate day);

    boolean existsByUserIdAndStartsOnLessThanEqualAndEndsOnGreaterThanEqual(Long userId, LocalDate last, LocalDate first);
}
