package pl.nexus.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.web.filter.OncePerRequestFilter;
import pl.nexus.user.AppUser;
import pl.nexus.user.UserRepository;

@Configuration
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean
    UserDetailsService userDetailsService(UserRepository users) {
        return email -> users.findByEmail(email.trim().toLowerCase())
                .map(u -> User.withUsername(u.email).password(u.passwordHash)
                        .roles(u.role.name()).disabled(!u.active).build())
                .orElseThrow(() -> new UsernameNotFoundException(email));
    }

    /** Endpointy dla n8n: klucz w nagłówku zamiast sesji. */
    @Bean
    @Order(1)
    SecurityFilterChain integration(HttpSecurity http, @Value("${nexus.integration-key}") String key) throws Exception {
        if (key.length() < 16) {
            throw new IllegalStateException("NEXUS_API_KEY musi mieć co najmniej 16 znaków");
        }
        byte[] expected = key.getBytes(StandardCharsets.UTF_8);
        return http.securityMatcher("/api/integration/**")
                .csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(a -> a.anyRequest().permitAll())
                .addFilterBefore(new OncePerRequestFilter() {
                    @Override
                    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                            throws ServletException, IOException {
                        String given = req.getHeader("X-Api-Key");
                        if (given == null || !MessageDigest.isEqual(expected, given.getBytes(StandardCharsets.UTF_8))) {
                            res.setStatus(HttpStatus.UNAUTHORIZED.value());
                            return;
                        }
                        chain.doFilter(req, res);
                    }
                }, AuthorizationFilter.class)
                .build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain app(HttpSecurity http, UserRepository users) throws Exception {
        return http
                .csrf(c -> c.spa())
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/api/public/**", "/error").permitAll()
                        .requestMatchers("/api/auth/me").authenticated()
                        // technik: dostęp tylko do własnych zleceń sprawdza OrderService
                        .requestMatchers(HttpMethod.GET, "/api/orders", "/api/orders/{id}", "/api/orders/{id}/protocol").authenticated()
                        .requestMatchers(HttpMethod.POST, "/api/orders/{id}/start", "/api/orders/{id}/complete").authenticated()
                        .requestMatchers("/api/users/technicians").hasAnyRole("ADMIN", "COORDINATOR")
                        .requestMatchers("/api/users/**").hasRole("ADMIN")
                        .anyRequest().hasAnyRole("ADMIN", "COORDINATOR"))
                .formLogin(f -> f.loginProcessingUrl("/api/auth/login")
                        .successHandler((req, res, auth) -> res.setStatus(204))
                        .failureHandler((req, res, e) -> res.setStatus(401)))
                .logout(l -> l.logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler((req, res, auth) -> res.setStatus(204)))
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .addFilterBefore(new RevokedUserFilter(users), AuthorizationFilter.class)
                .build();
    }

    /** Dezaktywacja konta lub zmiana roli działa od razu, a nie dopiero po wygaśnięciu sesji. */
    private static class RevokedUserFilter extends OncePerRequestFilter {
        private final UserRepository users;

        RevokedUserFilter(UserRepository users) {
            this.users = users;
        }

        @Override
        protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
                throws ServletException, IOException {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.getPrincipal() instanceof User principal) {
                AppUser user = users.findByEmail(principal.getUsername()).orElse(null);
                if (user == null || !user.active || auth.getAuthorities().stream()
                        .noneMatch(a -> ("ROLE_" + user.role).equals(a.getAuthority()))) {
                    if (req.getSession(false) != null) {
                        req.getSession(false).invalidate();
                    }
                    SecurityContextHolder.clearContext();
                    res.setStatus(HttpStatus.UNAUTHORIZED.value());
                    return;
                }
            }
            chain.doFilter(req, res);
        }
    }
}
