package pl.nexus.client;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.Sort;
import org.springframework.web.bind.annotation.*;
import pl.nexus.Category;
import pl.nexus.config.Errors;

@RestController
@RequestMapping("/api")
public class ClientController {

    public record ClientRequest(@NotBlank String name, @Email String email, String phone, String address, String notes) {}

    public record DeviceRequest(@NotNull Category category, @NotBlank String manufacturer, String model,
                                String serialNumber, String location, LocalDate installedOn,
                                @Min(1) @Max(120) Integer inspectionIntervalMonths, LocalDate nextInspectionOn) {}

    private final ClientRepository clients;
    private final DeviceRepository devices;

    ClientController(ClientRepository clients, DeviceRepository devices) {
        this.clients = clients;
        this.devices = devices;
    }

    @GetMapping("/clients")
    List<Client> list() {
        return clients.findAll(Sort.by("name"));
    }

    @GetMapping("/clients/{id}")
    Client get(@PathVariable Long id) {
        return clients.findById(id).orElseThrow(Errors::notFound);
    }

    @PostMapping("/clients")
    Client create(@Valid @RequestBody ClientRequest r) {
        return save(new Client(), r);
    }

    @PutMapping("/clients/{id}")
    Client update(@PathVariable Long id, @Valid @RequestBody ClientRequest r) {
        return save(get(id), r);
    }

    @DeleteMapping("/clients/{id}")
    void delete(@PathVariable Long id) {
        clients.deleteById(id);
    }

    private Client save(Client c, ClientRequest r) {
        c.name = r.name();
        c.email = r.email() == null || r.email().isBlank() ? null : r.email().trim().toLowerCase();
        c.phone = r.phone();
        c.address = r.address();
        c.notes = r.notes();
        return clients.save(c);
    }

    @GetMapping("/clients/{id}/devices")
    List<Device> devices(@PathVariable Long id) {
        return devices.findByClientIdOrderByManufacturer(id);
    }

    @PostMapping("/clients/{id}/devices")
    Device createDevice(@PathVariable Long id, @Valid @RequestBody DeviceRequest r) {
        Device d = new Device();
        d.client = get(id);
        return save(d, r);
    }

    @GetMapping("/devices/{id}")
    Device device(@PathVariable Long id) {
        return devices.findById(id).orElseThrow(Errors::notFound);
    }

    @PutMapping("/devices/{id}")
    Device updateDevice(@PathVariable Long id, @Valid @RequestBody DeviceRequest r) {
        return save(device(id), r);
    }

    @DeleteMapping("/devices/{id}")
    void deleteDevice(@PathVariable Long id) {
        devices.deleteById(id);
    }

    /** Przeglądy zaległe i przypadające w ciągu 60 dni. */
    @GetMapping("/inspections")
    List<Device> inspections() {
        return devices.findByNextInspectionOnLessThanEqualOrderByNextInspectionOn(LocalDate.now().plusDays(60));
    }

    private Device save(Device d, DeviceRequest r) {
        d.category = r.category();
        d.manufacturer = r.manufacturer();
        d.model = r.model();
        d.serialNumber = r.serialNumber();
        d.location = r.location();
        d.installedOn = r.installedOn();
        d.inspectionIntervalMonths = r.inspectionIntervalMonths();
        d.nextInspectionOn = r.nextInspectionOn();
        if (d.nextInspectionOn == null && d.inspectionIntervalMonths != null) {
            LocalDate base = d.installedOn == null ? LocalDate.now() : d.installedOn;
            d.nextInspectionOn = base.plusMonths(d.inspectionIntervalMonths);
        }
        return devices.save(d);
    }
}
