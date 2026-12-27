package com.healthdiary;

import com.healthdiary.dto.VitalDtos;
import com.healthdiary.entity.User;
import com.healthdiary.entity.VitalSign;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.exception.ResourceNotFoundException;
import com.healthdiary.repository.VitalSignRepository;
import com.healthdiary.service.ActivityLogService;
import com.healthdiary.service.VitalSignService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VitalSignServiceTest {

    @Mock
    private VitalSignRepository vitalSignRepository;

    @Mock
    private ActivityLogService activityLogService;

    @InjectMocks
    private VitalSignService vitalSignService;

    private User userA;

    @BeforeEach
    void setUp() {
        userA = new User();
        userA.setId(1L);
        userA.setEmail("alice@example.com");
        userA.setFullName("Alice Example");
    }

    @Test
    void calculatesBmiAccurately() {
        BigDecimal bmi = VitalSignService.calculateBmi(new BigDecimal("70.0"), new BigDecimal("175.0"));
        assertEquals(new BigDecimal("22.9"), bmi);
    }

    @Test
    void rejectsInvalidBloodPressureWhenSystolicNotAboveDiastolic() {
        VitalDtos.VitalRequest invalid = new VitalDtos.VitalRequest(
                VitalSign.VitalType.BLOOD_PRESSURE,
                80, 90, null, null, null, null, null, null, null, null,
                "", LocalDateTime.now()
        );
        assertThrows(BadRequestException.class, () -> vitalSignService.create(userA, invalid));
    }

    @Test
    void rejectsTemperatureOutsideCelsiusBounds() {
        VitalDtos.VitalRequest invalid = new VitalDtos.VitalRequest(
                VitalSign.VitalType.TEMPERATURE,
                null, null, null, new BigDecimal("52.0"), VitalSign.TempUnit.C,
                null, null, null, null, null,
                "", LocalDateTime.now()
        );
        assertThrows(BadRequestException.class, () -> vitalSignService.create(userA, invalid));
    }

    @Test
    void computesBmiOnWeightHeightCreate() {
        when(vitalSignRepository.save(any(VitalSign.class))).thenAnswer(inv -> inv.getArgument(0));

        VitalDtos.VitalRequest req = new VitalDtos.VitalRequest(
                VitalSign.VitalType.WEIGHT_HEIGHT,
                null, null, null, null, null, null, null, null,
                new BigDecimal("70.0"), new BigDecimal("175.0"),
                "Morning check", LocalDateTime.now()
        );

        VitalDtos.VitalDto dto = vitalSignService.create(userA, req);
        assertEquals(new BigDecimal("22.9"), dto.bmi());
    }

    @Test
    void enforcesUserIsolationOnDelete() {
        when(vitalSignRepository.findByIdAndUserId(99L, 1L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> vitalSignService.delete(userA, 99L));
    }
}
