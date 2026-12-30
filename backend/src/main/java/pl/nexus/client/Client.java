package pl.nexus.client;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
public class Client {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String name;
    public String email;
    public String phone;
    public String address;
    public String notes;
    /** Zapisuje je wyłącznie Geocoder. */
    @Column(insertable = false, updatable = false)
    public Double latitude;
    @Column(insertable = false, updatable = false)
    public Double longitude;
    public LocalDateTime createdAt = LocalDateTime.now();
}
