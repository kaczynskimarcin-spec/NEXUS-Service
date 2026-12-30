package pl.nexus.client;

import jakarta.persistence.*;
import java.time.LocalDate;
import pl.nexus.Category;

@Entity
public class Device {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    @ManyToOne(optional = false)
    public Client client;
    @Enumerated(EnumType.STRING)
    public Category category;
    public String manufacturer;
    public String model;
    public String serialNumber;
    public String location;
    public LocalDate installedOn;
    public Integer inspectionIntervalMonths;
    public LocalDate nextInspectionOn;
    public LocalDate reminderSentFor;

    public String label() {
        return model == null ? manufacturer : manufacturer + " " + model;
    }
}
