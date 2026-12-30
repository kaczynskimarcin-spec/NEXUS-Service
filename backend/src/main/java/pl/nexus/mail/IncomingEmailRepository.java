package pl.nexus.mail;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface IncomingEmailRepository extends JpaRepository<IncomingEmail, Long> {
    Optional<IncomingEmail> findByMessageId(String messageId);

    List<IncomingEmail> findTop200ByOrderByIdDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from IncomingEmail e where e.id = :id")
    Optional<IncomingEmail> lock(Long id);
}
