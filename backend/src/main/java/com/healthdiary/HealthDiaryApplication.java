package com.healthdiary;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class HealthDiaryApplication {

    public static void main(String[] args) {
        SpringApplication.run(HealthDiaryApplication.class, args);
    }
}
