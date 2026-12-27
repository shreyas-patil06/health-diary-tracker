package com.healthdiary.service;

import com.healthdiary.dto.MedicationDtos;
import com.healthdiary.entity.Medication;
import com.healthdiary.entity.User;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.exception.ResourceNotFoundException;
import com.healthdiary.repository.MedicationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class MedicationService {

    private final MedicationRepository medicationRepository;
    private final ActivityLogService activityLogService;

    public MedicationService(MedicationRepository medicationRepository, ActivityLogService activityLogService) {
        this.medicationRepository = medicationRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public List<MedicationDtos.MedicationDto> list(User user, Boolean active, String category, String search) {
        return medicationRepository.searchForUser(user.getId(), active, cleanOrNull(category), cleanOrNull(search))
                .stream()
                .map(MedicationDtos.MedicationDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public MedicationDtos.MedicationDto getById(User user, Long id) {
        Medication med = medicationRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found."));
        return MedicationDtos.MedicationDto.from(med);
    }

    @Transactional
    public MedicationDtos.MedicationDto create(User user, MedicationDtos.MedicationRequest req) {
        validateDateRange(req);

        Medication med = new Medication();
        med.setUser(user);
        applyRequest(med, req);
        Medication saved = medicationRepository.save(med);

        activityLogService.record(user, "MEDICATION_ADDED", "MEDICATIONS", "Added medication record.");
        return MedicationDtos.MedicationDto.from(saved);
    }

    @Transactional
    public MedicationDtos.MedicationDto update(User user, Long id, MedicationDtos.MedicationRequest req) {
        validateDateRange(req);

        Medication med = medicationRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found."));
        applyRequest(med, req);
        Medication saved = medicationRepository.save(med);

        activityLogService.record(user, "MEDICATION_UPDATED", "MEDICATIONS", "Updated medication record.");
        return MedicationDtos.MedicationDto.from(saved);
    }

    @Transactional
    public MedicationDtos.MedicationDto toggleActive(User user, Long id) {
        Medication med = medicationRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found."));
        med.setActive(!med.isActive());
        Medication saved = medicationRepository.save(med);

        activityLogService.record(user, "MEDICATION_TOGGLED", "MEDICATIONS",
                saved.isActive() ? "Reactivated medication." : "Paused medication.");
        return MedicationDtos.MedicationDto.from(saved);
    }

    @Transactional
    public void delete(User user, Long id) {
        Medication med = medicationRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found."));
        medicationRepository.delete(med);
        activityLogService.record(user, "MEDICATION_DELETED", "MEDICATIONS", "Deleted medication record.");
    }

    private void validateDateRange(MedicationDtos.MedicationRequest req) {
        if (req.endDate() != null && req.endDate().isBefore(req.startDate())) {
            throw new BadRequestException("End date cannot be earlier than start date.");
        }
    }

    private void applyRequest(Medication med, MedicationDtos.MedicationRequest req) {
        med.setName(req.name().trim());
        med.setCategory(orDefault(req.category(), "General"));
        med.setDosage(req.dosage().trim());
        med.setDosageUnit(orDefault(req.dosageUnit(), "mg"));
        med.setFrequency(orDefault(req.frequency(), "Once daily"));
        med.setTiming(orDefault(req.timing(), "Morning"));
        med.setStartDate(req.startDate());
        med.setEndDate(req.endDate());
        med.setInstructions(orDefault(req.instructions(), ""));
        med.setNotes(orDefault(req.notes(), ""));
        if (req.active() != null) {
            med.setActive(req.active());
        }
    }

    private String orDefault(String value, String fallback) {
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }

    private String cleanOrNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
