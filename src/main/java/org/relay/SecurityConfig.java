package org.relay;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class SecurityConfig {
    @Bean SecurityFilterChain security(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(requests -> requests
                .requestMatchers("/", "/app.css", "/transit.js", "/api/network",
                    "/api/live", "/api/stops/*/arrivals", "/actuator/health", "/actuator/prometheus", "/error").permitAll()
                .anyRequest().denyAll())
            .headers(headers -> headers.contentSecurityPolicy(policy ->
                policy.policyDirectives("default-src 'self'; img-src 'self' https://tile.openstreetmap.org; object-src 'none'; frame-ancestors 'none'")))
            .build();
    }
}
