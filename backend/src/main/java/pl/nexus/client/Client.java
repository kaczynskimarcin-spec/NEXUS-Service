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
    public LocalDateTime createdAt = LocalDateTime.now();
}
