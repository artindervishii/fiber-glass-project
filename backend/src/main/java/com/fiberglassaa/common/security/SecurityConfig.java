package com.fiberglassaa.common.security;

import com.fiberglassaa.common.api.ApiPaths;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Stateless API security: Bearer JWT on everything except login/refresh/logout, health and (in dev)
 * the API docs. Fine-grained checks (permission + scope) happen in services via {@link AccessScope}.
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http,
                                    AppSecurityProperties properties,
                                    CurrentUserAuthenticationConverter authenticationConverter,
                                    ProblemAuthenticationEntryPoint entryPoint,
                                    ProblemAccessDeniedHandler accessDeniedHandler,
                                    ProblemWriter problemWriter) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(authorize -> {
                    authorize.requestMatchers(HttpMethod.POST,
                            ApiPaths.V1 + "/auth/login",
                            ApiPaths.V1 + "/auth/refresh",
                            ApiPaths.V1 + "/auth/logout",
                            ApiPaths.V1 + "/auth/mfa/verify",
                            ApiPaths.V1 + "/auth/password/forgot",
                            ApiPaths.V1 + "/auth/password/token-info",
                            ApiPaths.V1 + "/auth/password/reset").permitAll();
                    authorize.requestMatchers(HttpMethod.GET, ApiPaths.V1 + "/auth/password/policy").permitAll();
                    authorize.requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll();
                    if (properties.publicApiDocs()) {
                        authorize.requestMatchers("/v3/api-docs", "/v3/api-docs/**", "/swagger-ui.html",
                                "/swagger-ui/**").permitAll();
                    }
                    authorize.requestMatchers("/error").permitAll();
                    authorize.anyRequest().authenticated();
                })
                .oauth2ResourceServer(resourceServer -> resourceServer
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(authenticationConverter))
                        .authenticationEntryPoint(entryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(entryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .addFilterAfter(new PasswordChangeRequiredFilter(problemWriter), BearerTokenAuthenticationFilter.class)
                // Same position; runs after the password-change check (filters of equal order keep this order).
                .addFilterAfter(new AppTokenScopeFilter(problemWriter), BearerTokenAuthenticationFilter.class);
        return http.build();
    }

    /** BCrypt by default, with {id} prefixes so the algorithm can be upgraded later. */
    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }
}
