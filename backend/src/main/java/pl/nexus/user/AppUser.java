package pl.nexus.user;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.LocalTime;
import java.util.HashSet;
import java.util.Set;
import pl.nexus.Category;

@Entity
public class AppUser {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String email;
    @JsonIgnore
    public String passwordHash;
    public String fullName;
    public String phone;
    @Enumerated(EnumType.STRING)
    public Role role;
    public boolean active = true;
    public LocalTime workStart = LocalTime.of(8, 0);
    public LocalTime workEnd = LocalTime.of(16, 0);

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_skill", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "skill")
    @Enumerated(EnumType.STRING)
    public Set<Category> skills = new HashSet<>();
}
