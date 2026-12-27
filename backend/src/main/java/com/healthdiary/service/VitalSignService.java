package com.healthdiary.service;

import com.healthdiary.dto.VitalDtos;
import com.healthdiary.entity.User;
import com.healthdiary.entity.VitalSign;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.exception.ResourceNotFoundException;
import com.healthdiary.repository.VitalSignRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class VitalSignService {

    private final VitalSignRepository vitalSignRepository;
    private final ActivityLogService activityLogService;

    public VitalSignService(VitalSignRepository vitalSignRepository, ActivityLogService activityLogService) {
        this.vitalSignRepository = vitalSignRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public Page<VitalDtos.VitalDto> list(
            User user,
            VitalSign.VitalType type,
            LocalDateTime from,
            LocalDateTime to,
            String search,
            Pageable pageable
    ) {
        return vitalSignRepository.searchForUser(user.getId(), type, from, to, clean(search), pageable)
                .map(VitalDtos.VitalDto::from);
    }

    @Transactional(readOnly = true)
    public List<VitalDtos.VitalDto> listAllForUser(User user) {
        return vitalSignRepository.findByUserIdOrderByMeasuredAtDesc(user.getId())
                .stream()
                .map(VitalDtos.VitalDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public VitalDtos.VitalDto getById(User user, Long id) {
        VitalSign vital = vitalSignRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Vital sign record not found."));
        return VitalDtos.VitalDto.from(vital);
    }

    @Transactional
    public VitalDtos.VitalDto create(User user, VitalDtos.VitalRequest request) {
        validateTypeSpecificFields(request);

        VitalSign vital = new VitalSign();
        vital.setUser(user);
        applyRequest(vital, request);
        VitalSign saved = vitalSignRepository.save(vital);

        activityLogService.record(user, "VITAL_RECORDED", "VITALS", "Recorded " + request.type().name() + " reading.");
        return VitalDtos.VitalDto.from(saved);
    }

    @Transactional
    public VitalDtos.VitalDto update(User user, Long id, VitalDtos.VitalRequest request) {
        VitalSign vital = vitalSignRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Vital sign record not found."));

        validateTypeSpecificFields(request);
        applyRequest(vital, request);
        VitalSign saved = vitalSignRepository.save(vital);

        activityLogService.record(user, "VITAL_UPDATED", "VITALS", "Updated " + request.type().name() + " reading.");
        return VitalDtos.VitalDto.from(saved);
    }

    @Transactional
    public void delete(User user, Long id) {
        VitalSign vital = vitalSignRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Vital sign record not found."));
        vitalSignRepository.delete(vital);
        activityLogService.record(user, "VITAL_DELETED", "VITALS", "Deleted " + vital.getType().name() + " reading.");
    }

    private void applyRequest(VitalSign vital, VitalDtos.VitalRequest req) {
        vital.setType(req.type());
        vital.setSystolic(req.systolic());
        vital.setDiastolic(req.diastolic());
        vital.setHeartRate(req.heartRate());
        vital.setTemperature(req.temperature());
        vital.setTempUnit(req.tempUnit() == null ? VitalSign.TempUnit.C : req.tempUnit());
        vital.setBloodSugar(req.bloodSugar());
        vital.setSugarUnit(req.sugarUnit() == null || req.sugarUnit().isBlank() ? "mg/dL" : req.sugarUnit().trim());
        vital.setSugarType(req.sugarType());
        vital.setWeightKg(req.weightKg());
        vital.setHeightCm(req.heightCm());
        vital.setBmi(calculateBmi(req.weightKg(), req.heightCm()));
        vital.setNotes(clean(req.notes()));
        vital.setMeasuredAt(req.measuredAt());
    }

    private void validateTypeSpecificFields(VitalDtos.VitalRequest req) {
        switch (req.type()) {
            case BLOOD_PRESSURE -> {
                if (req.systolic() == null || req.diastolic() == null) {
                    throw new BadRequestException("Systolic and diastolic values are required for blood pressure.");
                }
                if (req.systolic() <= req.diastolic()) {
                    throw new BadRequestException("Systolic pressure must be greater than diastolic pressure.");
                }
            }
            case HEART_RATE -> {
                if (req.heartRate() == null) {
                    throw new BadRequestException("Heart rate (bpm) is required.");
                }
            }
            case TEMPERATURE -> {
                if (req.temperature() == null) {
                    throw new BadRequestException("Temperature value is required.");
                }
                VitalSign.TempUnit unit = req.tempUnit() == null ? VitalSign.TempUnit.C : req.tempUnit();
                double temp = req.temperature().doubleValue();
                if (unit == VitalSign.TempUnit.C && (temp < 30.0 || temp > 45.0)) {
                    throw new BadRequestException("Temperature in Celsius must be between 30.0 and 45.0.");
                }
                if (unit == VitalSign.TempUnit.F && (temp < 86.0 || temp > 113.0)) {
                    throw new BadRequestException("Temperature in Fahrenheit must be between 86.0 and 113.0.");
                }
            }
            case BLOOD_SUGAR -> {
                if (req.bloodSugar() == null) {
                    throw new BadRequestException("Blood sugar value is required.");
                }
            }
            case WEIGHT_HEIGHT -> {
                if (req.weightKg() == null && req.heightCm() == null) {
                    throw new BadRequestException("Provide weight (kg) or height (cm).");
                }
            }
        }
    }

    public static BigDecimal calculateBmi(BigDecimal weightKg, BigDecimal heightCm) {
        if (weightKg == null || heightCm == null) return null;
        if (weightKg.compareTo(BigDecimal.ZERO) <= 0 || heightCm.compareTo(BigDecimal.ZERO) <= 0) return null;
        BigDecimal heightMeters = heightCm.divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
        BigDecimal heightSquared = heightMeters.multiply(heightMeters);
        if (heightSquared.compareTo(BigDecimal.ZERO) <= 0) return null;
        return weightKg.divide(heightSquared, 1, RoundingMode.HALF_UP);
    }

    private String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
