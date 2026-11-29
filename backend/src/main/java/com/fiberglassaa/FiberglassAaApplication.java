package com.fiberglassaa;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class FiberglassAaApplication {

    public static void main(String[] args) {
        SpringApplication.run(FiberglassAaApplication.class, args);
    }
}
