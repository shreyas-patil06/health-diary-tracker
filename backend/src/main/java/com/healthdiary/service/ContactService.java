package com.healthdiary.service;

import com.healthdiary.dto.ContactDtos;
import com.healthdiary.entity.ContactMessage;
import com.healthdiary.repository.ContactMessageRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ContactService {

    private final ContactMessageRepository contactMessageRepository;

    public ContactService(ContactMessageRepository contactMessageRepository) {
        this.contactMessageRepository = contactMessageRepository;
    }

    @Transactional
    public ContactDtos.ContactMessageDto submit(ContactDtos.ContactRequest req) {
        ContactMessage message = new ContactMessage();
        message.setName(req.name().trim());
        message.setEmail(req.email().trim().toLowerCase());
        message.setSubject(req.subject().trim());
        message.setMessage(req.message().trim());
        message.setRead(false);
        return ContactDtos.ContactMessageDto.from(contactMessageRepository.save(message));
    }
}
