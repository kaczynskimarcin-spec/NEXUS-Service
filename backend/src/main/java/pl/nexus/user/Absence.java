package pl.nexus.user;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
public class Absence {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public Long userId;
    public LocalDate startsOn;
    public LocalDate endsOn;
}
