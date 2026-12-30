package pl.nexus.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import pl.nexus.Category;
import pl.nexus.config.Errors;

@RestController
@RequestMapping("/api")
public class UserController {

    public record UserRequest(@NotBlank @Email String email, @Size(min = 10, max = 72) String password,
                              @NotBlank String fullName, String phone, @NotNull Role role, boolean active,
                              @NotNull LocalTime workStart, @NotNull LocalTime workEnd, @NotNull Set<Category> skills) {}

    public record AbsenceRequest(@NotNull Long userId, @NotNull LocalDate startsOn, @NotNull LocalDate endsOn) {}

    private final UserRepository users;
    private final AbsenceRepository absences;
    private final PasswordEncoder encoder;

    UserController(UserRepository users, AbsenceRepository absences, PasswordEncoder encoder) {
        this.users = users;
        this.absences = absences;
        this.encoder = encoder;
    }

    @GetMapping("/auth/me")
    AppUser me(Principal principal) {
        return users.findByEmail(principal.getName()).orElseThrow(Errors::notFound);
    }

    @GetMapping("/users")
    List<AppUser> list() {
        return users.findAll(Sort.by("fullName"));
    }

    @GetMapping("/users/technicians")
    List<AppUser> technicians() {
        return users.findByRoleAndActiveTrueOrderByFullName(Role.TECHNICIAN);
    }

    @PostMapping("/users")
    AppUser create(@Valid @RequestBody UserRequest r) {
        if (r.password() == null) {
            throw Errors.badRequest("Podaj hasło");
        }
        return save(new AppUser(), r);
    }

    @PutMapping("/users/{id}")
    AppUser update(@PathVariable Long id, @Valid @RequestBody UserRequest r, Principal principal) {
        AppUser user = users.findById(id).orElseThrow(Errors::notFound);
        if (user.email.equals(principal.getName())
                && (!r.active() || r.role() != Role.ADMIN || !r.email().equalsIgnoreCase(user.email))) {
            throw Errors.conflict("Nie możesz odebrać dostępu ani zmienić adresu własnemu kontu");
        }
        return save(user, r);
    }

    private AppUser save(AppUser user, UserRequest r) {
        if (!r.workEnd().isAfter(r.workStart())) {
            throw Errors.badRequest("Koniec pracy musi być po jej początku");
        }
        user.email = r.email().trim().toLowerCase();
        user.fullName = r.fullName();
        user.phone = r.phone();
        user.role = r.role();
        user.active = r.active();
        user.workStart = r.workStart();
        user.workEnd = r.workEnd();
        user.skills = r.skills();
        if (r.password() != null) {
            user.passwordHash = encoder.encode(r.password());
        }
        return users.save(user);
    }

    @GetMapping("/absences")
    List<Absence> absences() {
        return absences.findByEndsOnGreaterThanEqualOrderByStartsOn(LocalDate.now().minusDays(7));
    }

    @PostMapping("/absences")
    Absence addAbsence(@Valid @RequestBody AbsenceRequest r) {
        if (r.endsOn().isBefore(r.startsOn())) {
            throw Errors.badRequest("Koniec nieobecności jest przed początkiem");
        }
        Absence a = new Absence();
        a.userId = r.userId();
        a.startsOn = r.startsOn();
        a.endsOn = r.endsOn();
        return absences.save(a);
    }

    @DeleteMapping("/absences/{id}")
    void deleteAbsence(@PathVariable Long id) {
        absences.deleteById(id);
    }

    /** Pierwsze konto administratora, tylko przy pustej bazie. */
    @Bean
    static CommandLineRunner firstAdmin(UserRepository users, PasswordEncoder encoder,
                                        @Value("${nexus.admin-email}") String email,
                                        @Value("${nexus.admin-password}") String password) {
        return args -> {
            if (users.count() > 0) {
                return;
            }
            if (email.isBlank() || password.length() < 10) {
                throw new IllegalStateException("Ustaw ADMIN_EMAIL i ADMIN_PASSWORD (min. 10 znaków)");
            }
            AppUser admin = new AppUser();
            admin.email = email.trim().toLowerCase();
            admin.passwordHash = encoder.encode(password);
            admin.fullName = "Administrator";
            admin.role = Role.ADMIN;
            users.save(admin);
        };
    }
}
