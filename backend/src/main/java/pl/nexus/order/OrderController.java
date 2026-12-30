package pl.nexus.order;

import jakarta.persistence.criteria.Predicate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.security.Principal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import pl.nexus.Category;
import pl.nexus.client.ClientRepository;
import pl.nexus.client.Device;
import pl.nexus.client.DeviceRepository;
import pl.nexus.config.Errors;
import pl.nexus.user.AppUser;
import pl.nexus.user.Role;
import pl.nexus.user.UserRepository;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    public record OrderRequest(@NotNull Long clientId, Long deviceId, @NotNull Category category,
                               @NotNull OrderType type, boolean urgent, @NotBlank String description) {}

    public record ScheduleRequest(@NotNull Long technicianId, @NotNull LocalDateTime startsAt,
                                  @NotNull LocalDateTime endsAt) {}

    public record CompleteRequest(@NotBlank String workDone) {}

    private final OrderService service;
    private final OrderRepository orders;
    private final ClientRepository clients;
    private final DeviceRepository devices;
    private final UserRepository users;

    OrderController(OrderService service, OrderRepository orders, ClientRepository clients,
                    DeviceRepository devices, UserRepository users) {
        this.service = service;
        this.orders = orders;
        this.clients = clients;
        this.devices = devices;
        this.users = users;
    }

    /** Najnowsze 500 zleceń spełniających filtry; from/to to dni kalendarza (włącznie). */
    @GetMapping
    List<WorkOrder> list(@RequestParam(required = false) OrderStatus status,
                         @RequestParam(required = false) Long clientId,
                         @RequestParam(required = false) Long deviceId,
                         @RequestParam(required = false) LocalDate from,
                         @RequestParam(required = false) LocalDate to,
                         Principal principal) {
        AppUser user = user(principal);
        return orders.findAll((o, q, cb) -> {
            List<Predicate> p = new ArrayList<>();
            if (user.role == Role.TECHNICIAN) {
                p.add(cb.equal(o.get("technician").get("id"), user.id));
                p.add(cb.notEqual(o.get("status"), OrderStatus.PROPOSED));
            }
            if (status != null) p.add(cb.equal(o.get("status"), status));
            if (clientId != null) p.add(cb.equal(o.get("client").get("id"), clientId));
            if (deviceId != null) p.add(cb.equal(o.get("device").get("id"), deviceId));
            if (from != null) p.add(cb.greaterThan(o.get("endsAt"), from.atStartOfDay()));
            if (to != null) p.add(cb.lessThan(o.get("startsAt"), to.plusDays(1).atStartOfDay()));
            return cb.and(p.toArray(Predicate[]::new));
        }, PageRequest.of(0, 500, Sort.by("id").descending())).getContent();
    }

    @GetMapping("/{id}")
    WorkOrder get(@PathVariable Long id, Principal principal) {
        return service.getFor(id, user(principal));
    }

    @PostMapping
    WorkOrder create(@Valid @RequestBody OrderRequest r) {
        return service.create(clients.findById(r.clientId()).orElseThrow(Errors::notFound),
                device(r.deviceId()), r.category(), r.type(), r.urgent(), r.description());
    }

    @PutMapping("/{id}")
    WorkOrder update(@PathVariable Long id, @Valid @RequestBody OrderRequest r) {
        return service.update(id, device(r.deviceId()), r.category(), r.type(), r.urgent(), r.description());
    }

    @PostMapping("/{id}/propose")
    WorkOrder propose(@PathVariable Long id) {
        return service.proposeAgain(id);
    }

    @PostMapping("/{id}/schedule")
    WorkOrder schedule(@PathVariable Long id, @Valid @RequestBody ScheduleRequest r) {
        return service.schedule(id, r.technicianId(), r.startsAt(), r.endsAt());
    }

    @PostMapping("/{id}/confirm")
    WorkOrder confirm(@PathVariable Long id) {
        return service.confirm(id);
    }

    @PostMapping("/{id}/cancel")
    WorkOrder cancel(@PathVariable Long id) {
        return service.cancel(id);
    }

    @PostMapping("/{id}/start")
    WorkOrder start(@PathVariable Long id, Principal principal) {
        return service.start(id, user(principal));
    }

    @PostMapping("/{id}/complete")
    WorkOrder complete(@PathVariable Long id, @Valid @RequestBody CompleteRequest r, Principal principal) {
        return service.complete(id, r.workDone(), user(principal));
    }

    @GetMapping("/{id}/protocol")
    ResponseEntity<byte[]> protocol(@PathVariable Long id, Principal principal) {
        WorkOrder o = service.getFor(id, user(principal));
        if (o.status != OrderStatus.DONE) {
            throw Errors.conflict("Protokół powstaje po zakończeniu zlecenia");
        }
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "inline; filename=\"protokol-" + OrderService.number(o) + ".pdf\"")
                .body(ProtocolPdf.render(o));
    }

    private Device device(Long id) {
        return id == null ? null : devices.findById(id).orElseThrow(Errors::notFound);
    }

    private AppUser user(Principal principal) {
        return users.findByEmail(principal.getName()).orElseThrow(Errors::notFound);
    }
}
