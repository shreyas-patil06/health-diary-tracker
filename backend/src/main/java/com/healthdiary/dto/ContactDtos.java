package com.healthdiary.dto;

import com.healthdiary.entity.ContactMessage;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class ContactDtos {

    private ContactDtos() {}

    public record ContactRequest(
            @NotBlank(message = "Name is required.")
            @Size(min = 2, max = 120)
            String name,

            @NotBlank(message = "Email is required.")
            @Email(message = "Enter a valid email address.")
            @Size(max = 160)
            String email,

            @NotBlank(message = "Subject is required.")
            @Size(min = 2, max = 160)
            String subject,

            @NotBlank(message = "Message is required.")
            @Size(min = 10, max = 4000, message = "Message must be at least 10 characters.")
            String message
    ) {}

    public record ContactMessageDto(
            Long id,
            String name,
            String email,
            String subject,
            String message,
            boolean read,
            Instant createdAt
    ) {
        public static ContactMessageDto from(ContactMessage c) {
            return new ContactMessageDto(
                    c.getId(),
                    c.getName(),
                    c.getEmail(),
                    c.getSubject(),
                    c.getMessage(),
                    c.isRead(),
                    c.getCreatedAt()
            );
        }
    }
}
